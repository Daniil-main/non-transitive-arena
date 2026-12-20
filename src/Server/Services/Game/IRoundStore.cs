using Server.Models;

namespace Server.Services.Game;

public interface IRoundStore
{
    void Save(ActiveRound round);

    /// <summary>
    /// Atomically validates the player move index against the stored round snapshot
    /// and removes the round upon successful consumption (preventing replay/race conditions).
    /// </summary>
    bool TryConsumeForPlay(
        string? roundId,
        int playerMoveIndex,
        out ActiveRound? round,
        out string? errorCode,
        out string? errorMessage);
}
