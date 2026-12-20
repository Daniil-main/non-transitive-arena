namespace Server.Configuration;

public sealed class GameOptions
{
    public const string SectionName = "Game";

    public int MaxMoves { get; set; } = 51;
    public int MaxMoveNameLength { get; set; } = 40;
    public int MaxRandomNamesPerRequest { get; set; } = 50;
    public int RoundTtlMinutes { get; set; } = 15;
    public int RoundCacheSizeLimit { get; set; } = 10_000;
}
