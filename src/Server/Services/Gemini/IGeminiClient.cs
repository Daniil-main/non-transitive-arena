namespace Server.Services.Gemini;

public interface IGeminiClient
{
    bool IsConfigured { get; }

    Task<GeminiGenerateResponse> GenerateContentAsync(
        GeminiGenerateRequest request,
        CancellationToken cancellationToken = default);
}
