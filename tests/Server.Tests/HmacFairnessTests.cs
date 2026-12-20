using Server.Services.Game;

namespace Server.Tests;

public sealed class HmacFairnessTests
{
    private readonly HmacFairnessService _service = new();

    [Fact]
    public void ComputeHmacHex_MatchesKnownUtf8HexKeyVector()
    {
        // Known vector: key = "00112233...ff" (64-char lower hex treated as UTF-8 bytes), message = "Paper"
        const string key = "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f";
        const string message = "Paper";

        string digest = _service.ComputeHmacHex(key, message);

        const string expected = "d18945c6417194dfc67a4cac8e6d7d887c07bd2397588fc509aee3369ca7cc52";
        Assert.Equal(expected, digest);
        Assert.Equal(64, digest.Length);
        Assert.Equal(digest, digest.ToLowerInvariant());
        Assert.True(_service.VerifyHmac(key, message, digest));
        Assert.True(_service.VerifyHmac(key, message, digest.ToUpperInvariant()));
        Assert.False(_service.VerifyHmac(key, "Rock", digest));
    }

    [Fact]
    public void CreateRound_GeneratesLowerHexKeyAndVerifiableHmac()
    {
        string[] moves = ["Rock", "Paper", "Scissors"];
        var round = _service.CreateRound(moves);

        Assert.Equal(64, round.SecretKey.Length);
        Assert.Equal(round.SecretKey, round.SecretKey.ToLowerInvariant());
        Assert.Equal(64, round.Hmac.Length);
        Assert.Equal(round.Hmac, round.Hmac.ToLowerInvariant());
        Assert.InRange(round.ComputerMoveIndex, 0, moves.Length - 1);
        Assert.Equal(moves[round.ComputerMoveIndex], round.ComputerMove);
        Assert.True(_service.VerifyHmac(round.SecretKey, round.ComputerMove, round.Hmac));
    }

    [Fact]
    public void CreateRound_SnapshotsMovesIndependentlyFromCallerList()
    {
        var mutable = new List<string> { "Rock", "Paper", "Scissors" };
        var round = _service.CreateRound(mutable);

        mutable[0] = "Mutated";

        Assert.Equal("Rock", round.Moves[0]);
    }
}
