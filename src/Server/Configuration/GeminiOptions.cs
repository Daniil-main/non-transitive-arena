namespace Server.Configuration;

public sealed class GeminiOptions
{
    public const string SectionName = "Gemini";

    public string? ApiKey { get; set; }
    public string BaseUrl { get; set; } = "https://generativelanguage.googleapis.com/v1beta";
    public string Model { get; set; } = "gemini-3.5-flash-lite";
    public int TimeoutSeconds { get; set; } = 30;
    public int MaxHistoryMessages { get; set; } = 12;
    public int MaxQuestionLength { get; set; } = 500;
    public int ToolCallingThresholdMoves { get; set; } = 21;

    public bool IsConfigured => !string.IsNullOrWhiteSpace(ApiKey);
}
