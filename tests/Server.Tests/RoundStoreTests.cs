using Microsoft.Extensions.Options;
using Server.Configuration;
using Server.Models;
using Server.Services.Game;

namespace Server.Tests;

public sealed class RoundStoreTests
{
    [Fact]
    public void TryConsumeForPlay_IsSingleUseAndPreservesRoundOnInvalidIndex()
    {
        using var store = new RoundStore(Options.Create(new GameOptions { RoundTtlMinutes = 5 }));
        var fairness = new HmacFairnessService();
        var round = fairness.CreateRound(["Rock", "Paper", "Scissors"]);

        store.Save(round);

        // Invalid index must not consume the round
        bool badIndex = store.TryConsumeForPlay(round.RoundId, 99, out _, out var badCode, out _);
        Assert.False(badIndex);
        Assert.Equal(ErrorCodes.InvalidMoveIndex, badCode);

        // First valid play succeeds
        bool firstPlay = store.TryConsumeForPlay(round.RoundId, 1, out var consumed, out _, out _);
        Assert.True(firstPlay);
        Assert.NotNull(consumed);
        Assert.Equal(round.RoundId, consumed!.RoundId);

        // Replay attempt fails with ROUND_EXPIRED
        bool replay = store.TryConsumeForPlay(round.RoundId, 1, out _, out var replayCode, out _);
        Assert.False(replay);
        Assert.Equal(ErrorCodes.RoundExpired, replayCode);
    }

    [Fact]
    public void TryConsumeForPlay_AllowsExactlyOneWinnerUnderConcurrency()
    {
        using var store = new RoundStore(Options.Create(new GameOptions { RoundTtlMinutes = 5 }));
        var fairness = new HmacFairnessService();
        var round = fairness.CreateRound(["Rock", "Paper", "Scissors"]);
        store.Save(round);

        int successes = 0;
        Parallel.For(0, 16, _ =>
        {
            if (store.TryConsumeForPlay(round.RoundId, 0, out _, out _, out _))
            {
                Interlocked.Increment(ref successes);
            }
        });

        Assert.Equal(1, successes);
    }
}
