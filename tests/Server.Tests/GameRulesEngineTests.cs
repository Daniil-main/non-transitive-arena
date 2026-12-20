using Microsoft.Extensions.Options;
using Server.Configuration;
using Server.Models;
using Server.Services.Game;

namespace Server.Tests;

public sealed class GameRulesEngineTests
{
    private readonly GameRulesEngine _engine = new(Options.Create(new GameOptions
    {
        MaxMoves = 51,
        MaxMoveNameLength = 40
    }));

    [Fact]
    public void ClassicThreeMoves_FollowsRockPaperScissorsRules()
    {
        // Rock (0), Paper (1), Scissors (2)
        Assert.Equal(GameOutcome.Draw, _engine.Evaluate(3, 0, 0));
        Assert.Equal(GameOutcome.Win, _engine.Evaluate(3, 1, 0));  // Paper beats Rock
        Assert.Equal(GameOutcome.Win, _engine.Evaluate(3, 2, 1));  // Scissors beats Paper
        Assert.Equal(GameOutcome.Win, _engine.Evaluate(3, 0, 2));  // Rock beats Scissors
        Assert.Equal(GameOutcome.Lose, _engine.Evaluate(3, 0, 1)); // Rock loses to Paper
        Assert.Equal(GameOutcome.Lose, _engine.Evaluate(3, 1, 2)); // Paper loses to Scissors
        Assert.Equal(GameOutcome.Lose, _engine.Evaluate(3, 2, 0)); // Scissors loses to Rock
    }

    [Theory]
    [InlineData(3)]
    [InlineData(5)]
    [InlineData(7)]
    [InlineData(15)]
    [InlineData(51)]
    public void Evaluate_IsBalancedAndAntisymmetric_ForOddSizes(int n)
    {
        int expectedPerSide = (n - 1) / 2;

        for (int player = 0; player < n; player++)
        {
            int wins = 0;
            int losses = 0;
            int draws = 0;

            for (int computer = 0; computer < n; computer++)
            {
                var outcome = _engine.Evaluate(n, player, computer);
                var reversed = _engine.Evaluate(n, computer, player);

                switch (outcome)
                {
                    case GameOutcome.Draw:
                        Assert.Equal(player, computer);
                        Assert.Equal(GameOutcome.Draw, reversed);
                        draws++;
                        break;
                    case GameOutcome.Win:
                        Assert.Equal(GameOutcome.Lose, reversed);
                        wins++;
                        break;
                    case GameOutcome.Lose:
                        Assert.Equal(GameOutcome.Win, reversed);
                        losses++;
                        break;
                }
            }

            Assert.Equal(1, draws);
            Assert.Equal(expectedPerSide, wins);
            Assert.Equal(expectedPerSide, losses);
        }
    }

    [Fact]
    public void CounterAndBeatenByHelpers_AgreeWithEvaluate()
    {
        string[] moves = ["Osiris", "Borg", "Fire", "Kraken", "Nova", "Aether", "Ronin"];

        for (int target = 0; target < moves.Length; target++)
        {
            var winners = _engine.GetMovesThatBeat(moves, target);
            var losers = _engine.GetMovesBeatenBy(moves, target);

            Assert.Equal(3, winners.Count);
            Assert.Equal(3, losers.Count);

            foreach (var winner in winners)
            {
                int idx = _engine.FindMoveIndex(moves, winner);
                Assert.Equal(GameOutcome.Win, _engine.Evaluate(moves.Length, idx, target));
            }

            foreach (var loser in losers)
            {
                int idx = _engine.FindMoveIndex(moves, loser);
                Assert.Equal(GameOutcome.Lose, _engine.Evaluate(moves.Length, idx, target));
            }
        }
    }

    [Fact]
    public void ValidateMoves_RejectsInvalidConfigurations()
    {
        Assert.Equal(ErrorCodes.MinMovesRequired, _engine.ValidateMoves(["Rock", "Paper"]).ErrorCode);
        Assert.Equal(ErrorCodes.InvalidOddCount, _engine.ValidateMoves(["A", "B", "C", "D"]).ErrorCode);
        Assert.Equal(ErrorCodes.EmptyMoveName, _engine.ValidateMoves(["Rock", "   ", "Scissors"]).ErrorCode);
        Assert.Equal(ErrorCodes.DuplicateMoveName, _engine.ValidateMoves(["Rock", "rock", "Scissors"]).ErrorCode);
        Assert.Equal(ErrorCodes.InvalidMoveName, _engine.ValidateMoves(["Rock", "Bad\nMove", "Scissors"]).ErrorCode);
        Assert.Equal(ErrorCodes.MoveNameTooLong, _engine.ValidateMoves(["Rock", new string('X', 41), "Scissors"]).ErrorCode);

        var tooMany = Enumerable.Range(1, 53).Select(i => $"Move{i}").ToArray();
        Assert.Equal(ErrorCodes.MaxMovesExceeded, _engine.ValidateMoves(tooMany).ErrorCode);
    }

    [Fact]
    public void ValidateMoves_TrimsWhitespaceAndPreservesOrder()
    {
        var result = _engine.ValidateMoves(["  Rock ", "Paper", "Scissors  "]);
        Assert.True(result.IsValid);
        Assert.Equal(["Rock", "Paper", "Scissors"], result.NormalizedMoves);
    }

    [Fact]
    public void BuildRulesSummary_ContainsExpectedProbabilities()
    {
        var summary = _engine.BuildRulesSummary(["Rock", "Paper", "Scissors"]);
        Assert.Contains("N=3", summary);
        Assert.Contains("win=1/3 (33.33%)", summary);
        Assert.Contains("Paper: beats [Rock]; loses to [Scissors]", summary);
    }
}
