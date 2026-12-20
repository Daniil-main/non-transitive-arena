using Server.Models;

namespace Server.Services.Translation;

public interface IUiTranslationService
{
    bool IsValidLanguageTag(string? rawTag, out string normalizedTag);

    bool IsRtlLanguage(string normalizedTag);

    bool IsBaseLanguage(string normalizedTag);

    Task<TranslationResult> GetTranslationsAsync(
        string rawLanguageTag,
        CancellationToken cancellationToken = default);
}
