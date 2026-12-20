namespace Server.Models;

public enum GameOutcome
{
    Win,
    Lose,
    Draw
}

public sealed record GameLimitsDto(
    int MinMoves,
    int MaxMoves,
    int MaxMoveNameLength,
    int MaxRandomNamesPerRequest);

public sealed record FeatureFlagsDto(
    bool AiEnabled,
    bool DynamicTranslationEnabled);

public sealed record DefaultConfigResponse(
    IReadOnlyList<string> DefaultMoves,
    GameLimitsDto Limits,
    FeatureFlagsDto Features,
    IReadOnlyList<string> BaseLanguages);

public sealed record RandomNamesRequest(
    int Count,
    IReadOnlyList<string>? ExistingNames = null);

public sealed record RandomNamesResponse(
    IReadOnlyList<string> Names,
    string LocaleUsed);

public sealed record StartGameRequest(
    IReadOnlyList<string>? Moves);

public sealed record StartGameResponse(
    string RoundId,
    string Hmac,
    int MoveCount);

public sealed record PlayMoveRequest(
    string? RoundId,
    int PlayerMoveIndex);

public sealed record PlayMoveResponse(
    string RoundId,
    GameOutcome Result,
    string PlayerMove,
    int PlayerMoveIndex,
    string ComputerMove,
    int ComputerMoveIndex,
    string SecretKey,
    string Message,
    string Hmac);
