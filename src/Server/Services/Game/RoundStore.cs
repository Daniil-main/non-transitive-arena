using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;
using Server.Configuration;
using Server.Models;

namespace Server.Services.Game;

/// <summary>
/// Dedicated bounded in-memory store for active game rounds.
/// Isolated from translation caching so neither workload can evict the other.
/// </summary>
public sealed class RoundStore : IRoundStore, IDisposable
{
    private readonly MemoryCache _cache;
    private readonly TimeSpan _ttl;
    private readonly Lock _consumeLock = new();

    public RoundStore(IOptions<GameOptions> options)
    {
        var opts = options.Value;
        _ttl = TimeSpan.FromMinutes(Math.Max(1, opts.RoundTtlMinutes));
        _cache = new MemoryCache(new MemoryCacheOptions
        {
            SizeLimit = Math.Max(100, opts.RoundCacheSizeLimit)
        });
    }

    public void Save(ActiveRound round)
    {
        ArgumentNullException.ThrowIfNull(round);

        var entryOptions = new MemoryCacheEntryOptions
        {
            AbsoluteExpirationRelativeToNow = _ttl,
            Size = 1
        };

        _cache.Set(round.RoundId, round, entryOptions);
    }

    public bool TryConsumeForPlay(
        string? roundId,
        int playerMoveIndex,
        out ActiveRound? round,
        out string? errorCode,
        out string? errorMessage)
    {
        round = null;
        errorCode = null;
        errorMessage = null;

        if (string.IsNullOrWhiteSpace(roundId))
        {
            errorCode = ErrorCodes.RoundExpired;
            errorMessage = "Round not found or expired.";
            return false;
        }

        string normalizedId = roundId.Trim();

        lock (_consumeLock)
        {
            if (!_cache.TryGetValue(normalizedId, out ActiveRound? stored) || stored is null)
            {
                errorCode = ErrorCodes.RoundExpired;
                errorMessage = "Round not found or expired. Please start a new round.";
                return false;
            }

            if (playerMoveIndex < 0 || playerMoveIndex >= stored.Moves.Count)
            {
                errorCode = ErrorCodes.InvalidMoveIndex;
                errorMessage = $"Player move index must be between 0 and {stored.Moves.Count - 1}.";
                return false;
            }

            _cache.Remove(normalizedId);
            round = stored;
            return true;
        }
    }

    public void Dispose()
    {
        _cache.Dispose();
    }
}
