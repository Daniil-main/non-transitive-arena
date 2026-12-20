namespace Server.Models;

/// <summary>
/// Immutable server-side snapshot of a single round.
/// Stores the exact move list at start time so settings edits or language switches
/// can never invalidate HMAC or alter rules mid-round.
/// </summary>
public sealed record ActiveRound(
    string RoundId,
    IReadOnlyList<string> Moves,
    int ComputerMoveIndex,
    string ComputerMove,
    string SecretKey,
    string Hmac,
    DateTimeOffset CreatedAtUtc);
