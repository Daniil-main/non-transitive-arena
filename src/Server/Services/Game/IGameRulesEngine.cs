using Server.Models;

namespace Server.Services.Game;

public sealed record MoveValidationResult(
    bool IsValid,
    IReadOnlyList<string> NormalizedMoves,
    string? ErrorCode = null,
    string? ErrorMessage = null,
    IReadOnlyDictionary<string, object?>? Details = null)
{
    public static MoveValidationResult Success(IReadOnlyList<string> normalizedMoves) =>
        new(true, normalizedMoves);

    public static MoveValidationResult Failure(
        string errorCode,
        string errorMessage,
        IReadOnlyDictionary<string, object?>? details = null) =>
        new(false, [], errorCode, errorMessage, details);
}

public interface IGameRulesEngine
{
    IReadOnlyList<string> DefaultMoves { get; }

    MoveValidationResult ValidateMoves(IReadOnlyList<string>? moves);

    GameOutcome Evaluate(int moveCount, int playerMoveIndex, int computerMoveIndex);

    /// <summary>Returns the p moves that beat the move at targetIndex.</summary>
    IReadOnlyList<string> GetMovesThatBeat(IReadOnlyList<string> moves, int targetIndex);

    /// <summary>Returns the p moves that lose to the move at targetIndex.</summary>
    IReadOnlyList<string> GetMovesBeatenBy(IReadOnlyList<string> moves, int targetIndex);

    int FindMoveIndex(IReadOnlyList<string> moves, string moveName);

    /// <summary>Builds a compact, deterministic rule summary for AI grounding (Step 6).</summary>
    string BuildRulesSummary(IReadOnlyList<string> moves);
}
