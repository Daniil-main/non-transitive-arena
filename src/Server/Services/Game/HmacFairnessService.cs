using System.Security.Cryptography;
using System.Text;
using Server.Models;

namespace Server.Services.Game;

/// <summary>
/// Provably-fair commitment scheme:
/// - Key: 32 CSPRNG bytes formatted as a 64-character lowercase hex string.
/// - Message: exact UTF-8 move name of the computer (e.g. "Paper").
/// - HMAC: HMAC-SHA256 using UTF-8 bytes of the hex key string (matches online calculators by default).
/// </summary>
public sealed class HmacFairnessService : IHmacFairnessService
{
    private const int KeyLengthBytes = 32;

    public ActiveRound CreateRound(IReadOnlyList<string> normalizedMoves)
    {
        if (normalizedMoves is null || normalizedMoves.Count < GameRulesEngine.MinMoves || normalizedMoves.Count % 2 == 0)
        {
            throw new ArgumentException("Normalized moves must contain an odd count >= 3.", nameof(normalizedMoves));
        }

        var snapshot = normalizedMoves.ToArray();
        var keyBytes = RandomNumberGenerator.GetBytes(KeyLengthBytes);
        var secretKeyHex = Convert.ToHexStringLower(keyBytes);

        int computerMoveIndex = RandomNumberGenerator.GetInt32(snapshot.Length);
        string computerMove = snapshot[computerMoveIndex];
        string hmacHex = ComputeHmacHex(secretKeyHex, computerMove);

        return new ActiveRound(
            RoundId: Guid.NewGuid().ToString("N"),
            Moves: snapshot,
            ComputerMoveIndex: computerMoveIndex,
            ComputerMove: computerMove,
            SecretKey: secretKeyHex,
            Hmac: hmacHex,
            CreatedAtUtc: DateTimeOffset.UtcNow);
    }

    public string ComputeHmacHex(string secretKeyUtf8Hex, string message)
    {
        ArgumentException.ThrowIfNullOrEmpty(secretKeyUtf8Hex);
        ArgumentNullException.ThrowIfNull(message);

        byte[] keyBytes = Encoding.UTF8.GetBytes(secretKeyUtf8Hex);
        byte[] messageBytes = Encoding.UTF8.GetBytes(message);
        byte[] macBytes = HMACSHA256.HashData(keyBytes, messageBytes);

        return Convert.ToHexStringLower(macBytes);
    }

    public bool VerifyHmac(string secretKeyUtf8Hex, string message, string expectedHmacHex)
    {
        if (string.IsNullOrEmpty(secretKeyUtf8Hex) || message is null || string.IsNullOrWhiteSpace(expectedHmacHex))
        {
            return false;
        }

        string actualHex = ComputeHmacHex(secretKeyUtf8Hex, message);
        byte[] actualBytes = Encoding.ASCII.GetBytes(actualHex);
        byte[] expectedBytes = Encoding.ASCII.GetBytes(expectedHmacHex.Trim().ToLowerInvariant());

        return CryptographicOperations.FixedTimeEquals(actualBytes, expectedBytes);
    }
}
