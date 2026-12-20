namespace Server.Configuration;

public sealed class TranslationOptions
{
    public const string SectionName = "Translation";

    public string[] BaseLanguages { get; set; } = ["en", "ru"];
    public int CacheSizeLimit { get; set; } = 60;
    public int CacheTtlHours { get; set; } = 24;
}
