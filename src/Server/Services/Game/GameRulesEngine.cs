using System.Globalization;
using System.Text;
using Microsoft.Extensions.Options;
using Server.Configuration;
using Server.Models;

namespace Server.Services.Game;

public sealed class GameRulesEngine : IGameRulesEngine
{
    public const int MinMoves = 3;

    private static readonly IReadOnlyList<string> s_defaultMoves = ["Rock", "Paper", "Scissors"];
    private readonly GameOptions _options;

    public GameRulesEngine(IOptions<GameOptions> options)
    {
        _options = options.Value;
    }

    public IReadOnlyList<string> DefaultMoves => s_defaultMoves;

    public MoveValidationResult ValidateMoves(IReadOnlyList<string>? moves)
    {
        if (moves is null || moves.Count < MinMoves)
        {
            return MoveValidationResult.Failure(
                ErrorCodes.MinMovesRequired,
                $"At least {MinMoves} moves are required.",
                new Dictionary<string, object?> { ["min"] = MinMoves });
        }

        if (moves.Count > _options.MaxMoves)
        {
            return MoveValidationResult.Failure(
                ErrorCodes.MaxMovesExceeded,
                $"A maximum of {_options.MaxMoves} moves is allowed.",
                new Dictionary<string, object?> { ["max"] = _options.MaxMoves });
        }

        if (moves.Count % 2 == 0)
        {
            return MoveValidationResult.Failure(
                ErrorCodes.InvalidOddCount,
                "The number of moves must be odd.",
                new Dictionary<string, object?> { ["count"] = moves.Count });
        }

        var normalized = new List<string>(moves.Count);
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        for (int i = 0; i < moves.Count; i++)
        {
            var raw = moves[i];
            if (string.IsNullOrWhiteSpace(raw))
            {
                return MoveValidationResult.Failure(
                    ErrorCodes.EmptyMoveName,
                    $"Move at position {i + 1} cannot be empty.",
                    new Dictionary<string, object?> { ["index"] = i });
            }

            var trimmed = raw.Trim();

            if (trimmed.Any(char.IsControl))
            {
                return MoveValidationResult.Failure(
                    ErrorCodes.InvalidMoveName,
                    $"Move at position {i + 1} contains invalid control characters.",
                    new Dictionary<string, object?> { ["index"] = i });
            }

            if (trimmed.Length > _options.MaxMoveNameLength)
            {
                return MoveValidationResult.Failure(
                    ErrorCodes.MoveNameTooLong,
                    $"Move '{trimmed}' exceeds maximum length of {_options.MaxMoveNameLength} characters.",
                    new Dictionary<string, object?> { ["index"] = i, ["max"] = _options.MaxMoveNameLength });
            }

            if (!seen.Add(trimmed))
            {
                return MoveValidationResult.Failure(
                    ErrorCodes.DuplicateMoveName,
                    $"Duplicate move name: '{trimmed}'.",
                    new Dictionary<string, object?> { ["move"] = trimmed });
            }

            normalized.Add(trimmed);
        }

        return MoveValidationResult.Success(normalized);
    }

    public GameOutcome Evaluate(int moveCount, int playerMoveIndex, int computerMoveIndex)
    {
        if (moveCount < MinMoves || moveCount % 2 == 0)
        {
            throw new ArgumentException("Move count must be an odd integer >= 3.", nameof(moveCount));
        }

        if (playerMoveIndex < 0 || playerMoveIndex >= moveCount)
        {
            throw new ArgumentOutOfRangeException(nameof(playerMoveIndex), "Player move index is out of range.");
        }

        if (computerMoveIndex < 0 || computerMoveIndex >= moveCount)
        {
            throw new ArgumentOutOfRangeException(nameof(computerMoveIndex), "Computer move index is out of range.");
        }

        int half = (moveCount - 1) / 2;
        int distance = (playerMoveIndex - computerMoveIndex + moveCount) % moveCount;

        if (distance == 0)
        {
            return GameOutcome.Draw;
        }

        return distance <= half ? GameOutcome.Win : GameOutcome.Lose;
    }

    public IReadOnlyList<string> GetMovesThatBeat(IReadOnlyList<string> moves, int targetIndex)
    {
        ValidateIndexForQuery(moves, targetIndex);
        int n = moves.Count;
        int half = (n - 1) / 2;
        var result = new List<string>(half);

        // Move m beats targetIndex when (m - targetIndex + n) % n is in [1..half]
        for (int k = 1; k <= half; k++)
        {
            result.Add(moves[(targetIndex + k) % n]);
        }

        return result;
    }

    public IReadOnlyList<string> GetMovesBeatenBy(IReadOnlyList<string> moves, int targetIndex)
    {
        ValidateIndexForQuery(moves, targetIndex);
        int n = moves.Count;
        int half = (n - 1) / 2;
        var result = new List<string>(half);

        // targetIndex beats move m when (targetIndex - m + n) % n is in [1..half]
        for (int k = 1; k <= half; k++)
        {
            result.Add(moves[(targetIndex - k + n) % n]);
        }

        return result;
    }

    public int FindMoveIndex(IReadOnlyList<string> moves, string moveName)
    {
        if (string.IsNullOrWhiteSpace(moveName))
        {
            return -1;
        }

        var target = moveName.Trim();
        for (int i = 0; i < moves.Count; i++)
        {
            if (string.Equals(moves[i], target, StringComparison.OrdinalIgnoreCase))
            {
                return i;
            }
        }

        return -1;
    }

    public string BuildRulesSummary(IReadOnlyList<string> moves)
    {
        int n = moves.Count;
        int half = (n - 1) / 2;
        double winLosePct = (double)half / n * 100.0;
        double drawPct = 1.0 / n * 100.0;

        var sb = new StringBuilder();
        sb.AppendLine($"Ordered moves (N={n}, each move beats {half} preceding and loses to {half} following):");
        sb.AppendLine($"Against a uniformly random opponent, every move has identical expectation: " +
                      $"win={half}/{n} ({winLosePct.ToString("F2", CultureInfo.InvariantCulture)}%), " +
                      $"lose={half}/{n} ({winLosePct.ToString("F2", CultureInfo.InvariantCulture)}%), " +
                      $"draw=1/{n} ({drawPct.ToString("F2", CultureInfo.InvariantCulture)}%).");

        for (int i = 0; i < n; i++)
        {
            var beats = string.Join(", ", GetMovesBeatenBy(moves, i));
            var losesTo = string.Join(", ", GetMovesThatBeat(moves, i));
            sb.AppendLine($"- [{i}] {moves[i]}: beats [{beats}]; loses to [{losesTo}]");
        }

        return sb.ToString();
    }

    private static void ValidateIndexForQuery(IReadOnlyList<string> moves, int index)
    {
        if (moves.Count < MinMoves || moves.Count % 2 == 0)
        {
            throw new ArgumentException("Move count must be an odd integer >= 3.", nameof(moves));
        }

        if (index < 0 || index >= moves.Count)
        {
            throw new ArgumentOutOfRangeException(nameof(index));
        }
    }
}
