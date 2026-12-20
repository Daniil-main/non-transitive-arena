using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Server.Configuration;
using Server.Models;

namespace Server.Services.Gemini;

/// <summary>
/// Thin REST client for the Google Gemini generateContent API.
/// Passes the API key strictly via the x-goog-api-key header so secrets never appear in URLs or logs.
/// </summary>
public sealed class GeminiClient : IGeminiClient
{
    private static readonly JsonSerializerOptions s_jsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    private readonly HttpClient _httpClient;
    private readonly GeminiOptions _options;
    private readonly ILogger<GeminiClient> _logger;

    public GeminiClient(
        HttpClient httpClient,
        IOptions<GeminiOptions> options,
        ILogger<GeminiClient> logger)
    {
        _httpClient = httpClient;
        _options = options.Value;
        _logger = logger;
    }

    public bool IsConfigured => _options.IsConfigured;

    public async Task<GeminiGenerateResponse> GenerateContentAsync(
        GeminiGenerateRequest request,
        CancellationToken cancellationToken = default)
    {
        if (!_options.IsConfigured)
        {
            throw new GeminiException(
                ErrorCodes.AiDisabled,
                "Gemini API key is not configured.",
                StatusCodes.Status503ServiceUnavailable);
        }

        string baseUrl = _options.BaseUrl.TrimEnd('/');
        string model = _options.Model.Trim();
        string endpoint = $"{baseUrl}/models/{Uri.EscapeDataString(model)}:generateContent";

        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, endpoint)
        {
            Content = JsonContent.Create(request, options: s_jsonOptions)
        };
        httpRequest.Headers.Add("x-goog-api-key", _options.ApiKey!.Trim());

        HttpResponseMessage response;
        try
        {
            response = await _httpClient.SendAsync(httpRequest, cancellationToken);
        }
        catch (OperationCanceledException ex) when (!cancellationToken.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "Gemini request timed out after {Timeout}s.", _options.TimeoutSeconds);
            throw new GeminiException(
                ErrorCodes.AiError,
                "Gemini request timed out.",
                StatusCodes.Status504GatewayTimeout,
                ex);
        }
        catch (HttpRequestException ex)
        {
            _logger.LogWarning(ex, "Network error calling Gemini API.");
            throw new GeminiException(
                ErrorCodes.AiError,
                "Failed to reach Gemini API.",
                StatusCodes.Status502BadGateway,
                ex);
        }

        using (response)
        {
            string rawBody = await response.Content.ReadAsStringAsync(cancellationToken);

            if (response.StatusCode == HttpStatusCode.TooManyRequests)
            {
                _logger.LogWarning("Gemini API returned HTTP 429 Too Many Requests.");
                throw new GeminiException(
                    ErrorCodes.RateLimited,
                    "Gemini rate limit exceeded. Please try again shortly.",
                    StatusCodes.Status429TooManyRequests);
            }

            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning(
                    "Gemini API error HTTP {StatusCode} for model {Model}. Body length={BodyLength}",
                    (int)response.StatusCode,
                    model,
                    rawBody.Length);
                throw new GeminiException(
                    ErrorCodes.AiError,
                    $"Gemini API returned HTTP {(int)response.StatusCode}.",
                    StatusCodes.Status502BadGateway);
            }

            return ParseResponse(rawBody);
        }
    }

    public static JsonElement CreateTextPart(string text)
    {
        return JsonSerializer.SerializeToElement(new { text });
    }

    public static JsonElement CreateFunctionResponsePart(string name, object payload)
    {
        return JsonSerializer.SerializeToElement(new
        {
            functionResponse = new
            {
                name,
                response = payload
            }
        });
    }

    private GeminiGenerateResponse ParseResponse(string rawJson)
    {
        try
        {
            using var doc = JsonDocument.Parse(rawJson);
            var root = doc.RootElement;

            if (!root.TryGetProperty("candidates", out var candidates) ||
                candidates.ValueKind != JsonValueKind.Array ||
                candidates.GetArrayLength() == 0)
            {
                throw new GeminiException(
                    ErrorCodes.AiError,
                    "Gemini returned no candidates.",
                    StatusCodes.Status502BadGateway);
            }

            var candidate = candidates[0];
            string? finishReason = candidate.TryGetProperty("finishReason", out var finishEl) &&
                                   finishEl.ValueKind == JsonValueKind.String
                ? finishEl.GetString()
                : null;

            if (!candidate.TryGetProperty("content", out var contentEl) ||
                !contentEl.TryGetProperty("parts", out var partsEl) ||
                partsEl.ValueKind != JsonValueKind.Array)
            {
                throw new GeminiException(
                    ErrorCodes.AiError,
                    $"Gemini returned an empty response ({finishReason ?? "unknown"}).",
                    StatusCodes.Status502BadGateway);
            }

            string role = contentEl.TryGetProperty("role", out var roleEl) &&
                          roleEl.ValueKind == JsonValueKind.String
                ? roleEl.GetString() ?? "model"
                : "model";

            var clonedParts = new List<JsonElement>(partsEl.GetArrayLength());
            var textBuilder = new StringBuilder();
            var functionCalls = new List<GeminiFunctionCall>();

            foreach (var part in partsEl.EnumerateArray())
            {
                // Clone raw part verbatim so optional fields (e.g., thoughtSignature) round-trip cleanly.
                clonedParts.Add(part.Clone());

                // Skip internal thought summaries if returned by thinking-capable models.
                bool isThought = part.TryGetProperty("thought", out var thoughtEl) &&
                                 thoughtEl.ValueKind == JsonValueKind.True;

                if (!isThought && part.TryGetProperty("text", out var textEl) &&
                    textEl.ValueKind == JsonValueKind.String)
                {
                    textBuilder.Append(textEl.GetString());
                }

                if (part.TryGetProperty("functionCall", out var callEl) &&
                    callEl.ValueKind == JsonValueKind.Object &&
                    callEl.TryGetProperty("name", out var nameEl) &&
                    nameEl.ValueKind == JsonValueKind.String)
                {
                    string callName = nameEl.GetString()!;
                    JsonElement args = callEl.TryGetProperty("args", out var argsEl)
                        ? argsEl.Clone()
                        : JsonSerializer.SerializeToElement(new { });
                    functionCalls.Add(new GeminiFunctionCall(callName, args));
                }
            }

            string? combinedText = textBuilder.Length > 0 ? textBuilder.ToString().Trim() : null;

            return new GeminiGenerateResponse(
                CandidateContent: new GeminiContent(role, clonedParts),
                Text: combinedText,
                FunctionCalls: functionCalls,
                FinishReason: finishReason);
        }
        catch (GeminiException)
        {
            throw;
        }
        catch (JsonException ex)
        {
            _logger.LogWarning(ex, "Failed to parse Gemini JSON response.");
            throw new GeminiException(
                ErrorCodes.AiError,
                "Failed to parse response from Gemini API.",
                StatusCodes.Status502BadGateway,
                ex);
        }
    }
}
