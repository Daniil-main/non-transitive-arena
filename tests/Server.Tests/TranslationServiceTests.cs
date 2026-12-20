using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Server.Configuration;
using Server.Models;
using Server.Services.Gemini;
using Server.Services.Translation;

namespace Server.Tests;

public sealed class TranslationServiceTests
{
    private static string CreateTempLocalesDir()
    {
        string dir = Path.Combine(Path.GetTempPath(), $"ntg-locales-{Guid.NewGuid():N}");
        Directory.CreateDirectory(dir);
        File.WriteAllText(Path.Combine(dir, "en.json"), JsonSerializer.Serialize(new
        {
            arena = new
            {
                resultWin = "Victory!",
                resultWinDesc = "{{player}} beats {{computer}}",
                movesBadge_other = "{{count}} moves",
                brand = "HMAC-SHA256"
            }
        }));
        File.WriteAllText(Path.Combine(dir, "ru.json"), JsonSerializer.Serialize(new
        {
            arena = new
            {
                resultWin = "Победа!",
                resultWinDesc = "{{player}} бьёт {{computer}}",
                movesBadge_other = "{{count}} ходов",
                brand = "HMAC-SHA256"
            }
        }));
        return dir;
    }

    private sealed class StubGeminiClient : IGeminiClient
    {
        public bool IsConfigured { get; set; } = true;
        public int Calls { get; private set; }
        public Func<GeminiGenerateRequest, GeminiGenerateResponse>? Handler { get; set; }

        public Task<GeminiGenerateResponse> GenerateContentAsync(
            GeminiGenerateRequest request,
            CancellationToken cancellationToken = default)
        {
            Calls++;
            if (!IsConfigured)
            {
                throw new GeminiException(ErrorCodes.AiDisabled, "Disabled", 503);
            }

            return Task.FromResult(Handler!(request));
        }
    }

    [Fact]
    public void PlaceholdersMatch_EnforcesExactMultiset()
    {
        Assert.True(GeminiUiTranslationService.PlaceholdersMatch(
            "{{player}} beats {{computer}}",
            "{{computer}} a été battu par {{player}}"));

        Assert.False(GeminiUiTranslationService.PlaceholdersMatch(
            "{{player}} beats {{computer}}",
            "{{player}} beats unknown"));

        Assert.False(GeminiUiTranslationService.PlaceholdersMatch(
            "{{count}} moves",
            "{{count}} {{count}} moves"));
    }

    [Fact]
    public async Task GetTranslationsAsync_ServesBaseAndDetectsRtl()
    {
        string dir = CreateTempLocalesDir();
        try
        {
            var stub = new StubGeminiClient { IsConfigured = false };
            using var service = new GeminiUiTranslationService(
                stub,
                Options.Create(new TranslationOptions { BaseLanguages = ["en", "ru"] }),
                NullLogger<GeminiUiTranslationService>.Instance,
                dir);

            var ru = await service.GetTranslationsAsync("ru-RU");
            Assert.Equal("base", ru.Source);
            Assert.False(ru.IsRtl);
            Assert.Equal("Победа!", ru.Bundle["arena"]!["resultWin"]!.GetValue<string>());
            Assert.Equal(0, stub.Calls);
            Assert.True(service.IsRtlLanguage("ar"));
            Assert.True(service.IsRtlLanguage("he-IL"));
        }
        finally
        {
            Directory.Delete(dir, true);
        }
    }

    [Fact]
    public async Task GetTranslationsAsync_TranslatesCachesAndRepairsBrokenPlaceholder()
    {
        string dir = CreateTempLocalesDir();
        try
        {
            var stub = new StubGeminiClient
            {
                Handler = _ => new GeminiGenerateResponse(
                    CandidateContent: null,
                    Text: JsonSerializer.Serialize(new Dictionary<string, string>
                    {
                        ["arena.resultWin"] = "Victoire !",
                        ["arena.resultWinDesc"] = "{{player}} bat {{WRONG}}",
                        ["arena.movesBadge_other"] = "{{count}} coups",
                        ["arena.brand"] = "HMAC-SHA256"
                    }),
                    FunctionCalls: [],
                    FinishReason: "STOP")
            };

            using var service = new GeminiUiTranslationService(
                stub,
                Options.Create(new TranslationOptions { BaseLanguages = ["en", "ru"], CacheSizeLimit = 20, CacheTtlHours = 1 }),
                NullLogger<GeminiUiTranslationService>.Instance,
                dir);

            var first = await service.GetTranslationsAsync("fr");
            Assert.Equal("gemini", first.Source);
            Assert.Equal("Victoire !", first.Bundle["arena"]!["resultWin"]!.GetValue<string>());
            Assert.Equal("{{player}} beats {{computer}}", first.Bundle["arena"]!["resultWinDesc"]!.GetValue<string>());
            Assert.Equal(1, stub.Calls);

            var second = await service.GetTranslationsAsync("fr");
            Assert.Equal("cache", second.Source);
            Assert.Equal(1, stub.Calls);
        }
        finally
        {
            Directory.Delete(dir, true);
        }
    }

    [Fact]
    public async Task GetTranslationsAsync_RejectsInvalidLanguageCode()
    {
        string dir = CreateTempLocalesDir();
        try
        {
            using var service = new GeminiUiTranslationService(
                new StubGeminiClient(),
                Options.Create(new TranslationOptions()),
                NullLogger<GeminiUiTranslationService>.Instance,
                dir);

            var ex = await Assert.ThrowsAsync<GeminiException>(() => service.GetTranslationsAsync("../../../etc"));
            Assert.Equal(ErrorCodes.InvalidLanguage, ex.ErrorCode);
            Assert.Equal(400, ex.HttpStatusCode);
        }
        finally
        {
            Directory.Delete(dir, true);
        }
    }

    [Fact]
    public async Task GeminiClient_SendsApiKeyInHeaderNotUrl()
    {
        Uri? capturedUri = null;
        string? capturedKeyHeader = null;

        var handler = new DelegateHandler(req =>
        {
            capturedUri = req.RequestUri;
            capturedKeyHeader = req.Headers.TryGetValues("x-goog-api-key", out var vals) ? vals.FirstOrDefault() : null;
            string okJson = """{"candidates":[{"content":{"role":"model","parts":[{"text":"Hello"}]},"finishReason":"STOP"}]}""";
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(okJson, Encoding.UTF8, "application/json")
            });
        });

        using var http = new HttpClient(handler);
        var client = new GeminiClient(
            http,
            Options.Create(new GeminiOptions { ApiKey = "SECRET-KEY-TEST", Model = "gemini-3.5-flash-lite" }),
            NullLogger<GeminiClient>.Instance);

        var resp = await client.GenerateContentAsync(new GeminiGenerateRequest(
            [new GeminiContent("user", [GeminiClient.CreateTextPart("Hi")])]));

        Assert.Equal("Hello", resp.Text);
        Assert.Equal("SECRET-KEY-TEST", capturedKeyHeader);
        Assert.NotNull(capturedUri);
        Assert.DoesNotContain("SECRET-KEY-TEST", capturedUri!.ToString());
    }

    private sealed class DelegateHandler(Func<HttpRequestMessage, Task<HttpResponseMessage>> fn) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
            => fn(request);
    }
}
