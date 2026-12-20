using System.Text.Json;
using Microsoft.Extensions.Options;
using Server.Configuration;
using Server.Models;
using Server.Services.Assistant;
using Server.Services.Game;
using Server.Services.Gemini;

namespace Server.Tests;

public sealed class AssistantServiceTests
{
    private readonly GameRulesEngine _rules = new(Options.Create(new GameOptions
    {
        MaxMoves = 51,
        MaxMoveNameLength = 40
    }));

    private sealed class SequenceGeminiClient(Queue<GeminiGenerateResponse> queue) : IGeminiClient
    {
        public bool IsConfigured { get; set; } = true;
        public List<GeminiGenerateRequest> Requests { get; } = [];

        public Task<GeminiGenerateResponse> GenerateContentAsync(
            GeminiGenerateRequest request,
            CancellationToken cancellationToken = default)
        {
            Requests.Add(request);
            return Task.FromResult(queue.Dequeue());
        }
    }

    [Fact]
    public async Task AskAsync_SmallSet_UsesSummaryModeWithoutTools()
    {
        var client = new SequenceGeminiClient(new Queue<GeminiGenerateResponse>(
        [
            new GeminiGenerateResponse(null, "Paper beats Rock.", [], "STOP")
        ]));

        var service = new GeminiAssistantService(client, _rules, Options.Create(new GeminiOptions
        {
            ApiKey = "test-key",
            ToolCallingThresholdMoves = 21
        }));

        var response = await service.AskAsync(new AssistantAskRequest(
            Moves: ["Rock", "Paper", "Scissors"],
            Question: "What beats Rock?",
            Language: "en"));

        Assert.Equal("summary", response.Mode);
        Assert.False(response.UsedTools);
        Assert.Empty(response.ToolsInvoked);
        Assert.Null(client.Requests[0].Tools);
        Assert.Equal("Paper beats Rock.", response.Answer);
    }

    [Fact]
    public async Task AskAsync_LargeSet_UsesDeterministicToolCallingLoop()
    {
        string[] moves = Enumerable.Range(1, 21).Select(i => $"Move{i}").ToArray();
        var toolArgs = JsonSerializer.SerializeToElement(new { move_name = "Move1" });

        var client = new SequenceGeminiClient(new Queue<GeminiGenerateResponse>(
        [
            new GeminiGenerateResponse(
                CandidateContent: new GeminiContent("model", [JsonSerializer.SerializeToElement(new { functionCall = new { name = "get_moves_that_beat", args = new { move_name = "Move1" } } })]),
                Text: null,
                FunctionCalls: [new GeminiFunctionCall("get_moves_that_beat", toolArgs)],
                FinishReason: "STOP"),
            new GeminiGenerateResponse(
                CandidateContent: null,
                Text: "Move2 through Move11 beat Move1.",
                FunctionCalls: [],
                FinishReason: "STOP")
        ]));

        var service = new GeminiAssistantService(client, _rules, Options.Create(new GeminiOptions
        {
            ApiKey = "test-key",
            ToolCallingThresholdMoves = 21
        }));

        var response = await service.AskAsync(new AssistantAskRequest(
            Moves: moves,
            Question: "What beats Move1?",
            Language: "en"));

        Assert.Equal("tools", response.Mode);
        Assert.True(response.UsedTools);
        Assert.Equal(["get_moves_that_beat"], response.ToolsInvoked);
        Assert.Equal(2, client.Requests.Count);
        Assert.NotNull(client.Requests[0].Tools);
    }

    [Fact]
    public void AssistantService_HasNoDependencyOnRoundStoreOrHmacFairness()
    {
        var ctorParams = typeof(GeminiAssistantService)
            .GetConstructors()
            .SelectMany(c => c.GetParameters())
            .Select(p => p.ParameterType)
            .ToArray();

        Assert.DoesNotContain(typeof(IRoundStore), ctorParams);
        Assert.DoesNotContain(typeof(IHmacFairnessService), ctorParams);
    }

    [Fact]
    public async Task AskAsync_RejectsInvalidLastRoundMoves()
    {
        var client = new SequenceGeminiClient(new Queue<GeminiGenerateResponse>());
        var service = new GeminiAssistantService(client, _rules, Options.Create(new GeminiOptions { ApiKey = "test" }));

        var ex = await Assert.ThrowsAsync<GeminiException>(() => service.AskAsync(new AssistantAskRequest(
            Moves: ["Rock", "Paper", "Scissors"],
            Question: "Why did I lose?",
            LastRound: new LastRoundContextDto("Ghost", "Rock", GameOutcome.Lose))));

        Assert.Equal(ErrorCodes.InvalidLastRound, ex.ErrorCode);
    }
}
