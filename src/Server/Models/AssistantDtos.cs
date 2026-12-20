namespace Server.Models;

public sealed record AssistantChatMessageDto(
    string Role,
    string Content);

public sealed record LastRoundContextDto(
    string PlayerMove,
    string ComputerMove,
    GameOutcome Result);

public sealed record AssistantAskRequest(
    IReadOnlyList<string>? Moves,
    string? Question,
    string? Language = "en",
    IReadOnlyList<AssistantChatMessageDto>? History = null,
    LastRoundContextDto? LastRound = null);

public sealed record AssistantAskResponse(
    string Answer,
    bool UsedTools,
    IReadOnlyList<string> ToolsInvoked,
    string Mode);
