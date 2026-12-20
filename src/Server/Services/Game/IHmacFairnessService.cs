using Server.Models;

namespace Server.Services.Game;

public interface IHmacFairnessService
{
    ActiveRound CreateRound(IReadOnlyList<string> normalizedMoves);

    string ComputeHmacHex(string secretKeyUtf8Hex, string message);

    bool VerifyHmac(string secretKeyUtf8Hex, string message, string expectedHmacHex);
}
