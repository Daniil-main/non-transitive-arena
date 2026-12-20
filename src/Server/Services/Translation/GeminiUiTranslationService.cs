using System.Collections.Concurrent;
using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Server.Configuration;
using Server.Models;
using Server.Services.Gemini;

namespace Server.Services.Translation;

/// <summary>
/// Serves built-in locale files (en, ru) from the single source of truth copied at build time
/// and dynamically translates the English dictionary into any valid BCP-47 language via Gemini.
/// Uses a dedicated MemoryCache isolated from RoundStore plus per-language SemaphoreSlim deduplication.
/// </summary>
public sealed partial class GeminiUiTranslationService : IUiTranslationService, IDisposable
{
    private const double MinAcceptedKeyCoverage = 0.75;

    private static readonly HashSet<string> s_rtlSubtags = new(StringComparer.OrdinalIgnoreCase)
    {
        "ar", "he", "fa", "ur", "ps", "sd", "ug", "yi", "dv", "ckb", "ku"
    };

    private readonly IGeminiClient _geminiClient;
    private readonly TranslationOptions _options;
    private readonly ILogger<GeminiUiTranslationService> _logger;
    private readonly MemoryCache _cache;
    private readonly TimeSpan _cacheTtl;
    private readonly ConcurrentDictionary<string, SemaphoreSlim> _locks = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, string> _baseRawJson = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, string> _englishFlat;
    private readonly List<string> _englishKeys;
    private readonly string _englishNestedRaw;

    public GeminiUiTranslationService(
        IGeminiClient geminiClient,
        IOptions<TranslationOptions> options,
        ILogger<GeminiUiTranslationService> logger,
        string? localesDirectory = null)
    {
        _geminiClient = geminiClient;
        _options = options.Value;
        _logger = logger;

        _cacheTtl = TimeSpan.FromHours(Math.Max(1, _options.CacheTtlHours));
        _cache = new MemoryCache(new MemoryCacheOptions
        {
            SizeLimit = Math.Max(10, _options.CacheSizeLimit)
        });

        string resolvedDir = localesDirectory ?? ResolveLocalesDirectory();
        foreach (string baseLang in _options.BaseLanguages)
        {
            string normalized = NormalizeSubtag(baseLang);
            string path = Path.Combine(resolvedDir, $"{normalized}.json");
            if (File.Exists(path))
            {
                _baseRawJson[normalized] = File.ReadAllText(path);
            }
        }

        if (!_baseRawJson.TryGetValue("en", out string? enJson))
        {
            throw new FileNotFoundException($"Required base locale file 'en.json' not found in '{resolvedDir}'.");
        }

        _englishNestedRaw = enJson;
        var enNode = JsonNode.Parse(enJson)?.AsObject()
            ?? throw new InvalidDataException("Base locale 'en.json' must be a JSON object.");

        _englishFlat = new Dictionary<string, string>(StringComparer.Ordinal);
        Flatten(enNode, string.Empty, _englishFlat);
        _englishKeys = [.. _englishFlat.Keys];
    }

    public bool IsValidLanguageTag(string? rawTag, out string normalizedTag)
    {
        normalizedTag = string.Empty;
        if (string.IsNullOrWhiteSpace(rawTag))
        {
            return false;
        }

        string trimmed = rawTag.Trim();
        if (trimmed.Length is < 2 or > 20 || !Bcp47Regex().IsMatch(trimmed))
        {
            return false;
        }

        try
        {
            var culture = CultureInfo.GetCultureInfo(trimmed);
            // Reject synthetic/unknown culture tags on platforms that synthesize them.
            if (string.IsNullOrWhiteSpace(culture.Name) ||
                culture.EnglishName.StartsWith("Unknown Language", StringComparison.OrdinalIgnoreCase))
            {
                return false;
            }

            normalizedTag = NormalizeSubtag(culture.Name);
            return true;
        }
        catch (CultureNotFoundException)
        {
            return false;
        }
    }

    public bool IsRtlLanguage(string normalizedTag)
    {
        if (string.IsNullOrWhiteSpace(normalizedTag))
        {
            return false;
        }

        string primary = normalizedTag.Split('-')[0];
        if (s_rtlSubtags.Contains(primary))
        {
            return true;
        }

        try
        {
            return CultureInfo.GetCultureInfo(normalizedTag).TextInfo.IsRightToLeft;
        }
        catch (CultureNotFoundException)
        {
            return false;
        }
    }

    public bool IsBaseLanguage(string normalizedTag)
    {
        if (_baseRawJson.ContainsKey(normalizedTag))
        {
            return true;
        }

        string primary = normalizedTag.Split('-')[0];
        return _baseRawJson.ContainsKey(primary);
    }

    public async Task<TranslationResult> GetTranslationsAsync(
        string rawLanguageTag,
        CancellationToken cancellationToken = default)
    {
        if (!IsValidLanguageTag(rawLanguageTag, out string normalized))
        {
            throw new GeminiException(
                ErrorCodes.InvalidLanguage,
                $"Invalid language code: '{rawLanguageTag}'.",
                StatusCodes.Status400BadRequest);
        }

        bool isRtl = IsRtlLanguage(normalized);

        // 1. Check built-in base locales (exact tag or primary language fallback, e.g. ru-RU -> ru)
        if (TryGetBaseLocale(normalized, out string baseRaw))
        {
            var baseBundle = JsonNode.Parse(baseRaw)!.AsObject();
            return new TranslationResult(normalized, baseBundle, "base", isRtl);
        }

        // 2. Check dynamic translation cache before acquiring lock
        if (_cache.TryGetValue(normalized, out string? cachedRaw) && cachedRaw is not null)
        {
            return new TranslationResult(normalized, JsonNode.Parse(cachedRaw)!.AsObject(), "cache", isRtl);
        }

        // 3. Fail fast if Gemini is not configured
        if (!_geminiClient.IsConfigured)
        {
            throw new GeminiException(
                ErrorCodes.AiDisabled,
                "Dynamic translation is unavailable because Gemini API key is not configured.",
                StatusCodes.Status503ServiceUnavailable);
        }

        // 4. Deduplicate concurrent requests for the same language
        var gate = _locks.GetOrAdd(normalized, _ => new SemaphoreSlim(1, 1));
        await gate.WaitAsync(cancellationToken);
        try
        {
            if (_cache.TryGetValue(normalized, out cachedRaw) && cachedRaw is not null)
            {
                return new TranslationResult(normalized, JsonNode.Parse(cachedRaw)!.AsObject(), "cache", isRtl);
            }

            JsonObject translatedBundle = await TranslateWithGeminiAsync(normalized, cancellationToken);
            string serialized = translatedBundle.ToJsonString();

            _cache.Set(normalized, serialized, new MemoryCacheEntryOptions
            {
                AbsoluteExpirationRelativeToNow = _cacheTtl,
                Size = 1
            });

            return new TranslationResult(normalized, translatedBundle, "gemini", isRtl);
        }
        finally
        {
            gate.Release();
        }
    }

    private async Task<JsonObject> TranslateWithGeminiAsync(string targetTag, CancellationToken cancellationToken)
    {
        string targetDisplayName = targetTag;
        try
        {
            targetDisplayName = $"{CultureInfo.GetCultureInfo(targetTag).EnglishName} ({targetTag})";
        }
        catch (CultureNotFoundException)
        {
            // Keep raw tag
        }

        string payloadJson = JsonSerializer.Serialize(_englishFlat);
        string systemPrompt = $$$"""
            You are a professional software UI localizer.
            Translate the JSON object's string values from English into {{{targetDisplayName}}}.

            Strict rules:
            1. Return ONLY a valid flat JSON object with the exact same keys as the input.
            2. Do NOT add, remove, or rename any key.
            3. Keep every interpolation placeholder verbatim, e.g. {{count}}, {{move}}, {{moveA}}, {{moveB}}, {{player}}, {{computer}}, {{lang}}, {{min}}, {{max}}, {{half}}, {{maxKey}}, {{index}}, {{locale}}, {{code}}.
            4. Do NOT translate brand/protocol/technical tokens: HMAC-SHA256, UTF-8, RPS, Bogus, Gemini, RTL.
            5. Keep phrasing concise and natural for game UI buttons, badges, and tooltips.
            """;

        var request = new GeminiGenerateRequest(
            Contents:
            [
                new GeminiContent("user", [GeminiClient.CreateTextPart(payloadJson)])
            ],
            SystemInstruction: new GeminiContent(null, [GeminiClient.CreateTextPart(systemPrompt)]),
            GenerationConfig: new GeminiGenerationConfig(
                Temperature: 0.1,
                ResponseMimeType: "application/json",
                MaxOutputTokens: 8192));

        GeminiGenerateResponse response = await _geminiClient.GenerateContentAsync(request, cancellationToken);
        if (string.IsNullOrWhiteSpace(response.Text))
        {
            throw new GeminiException(
                ErrorCodes.TranslationFailed,
                "Translation model returned an empty payload.",
                StatusCodes.Status502BadGateway);
        }

        string cleanedJson = StripMarkdownFence(response.Text);
        Dictionary<string, string> candidateFlat;
        try
        {
            candidateFlat = JsonSerializer.Deserialize<Dictionary<string, string>>(cleanedJson)
                ?? throw new JsonException("Null JSON dictionary.");
        }
        catch (JsonException ex)
        {
            _logger.LogWarning(ex, "Invalid JSON translation output for language {Lang}.", targetTag);
            throw new GeminiException(
                ErrorCodes.TranslationFailed,
                "Translation model returned invalid JSON.",
                StatusCodes.Status502BadGateway,
                ex);
        }

        var validatedFlat = ValidateAndRepair(candidateFlat, targetTag);
        return UnflattenLikeEnglish(validatedFlat);
    }

    /// <summary>
    /// Validates every key and exact {{placeholder}} token multiset against the English source.
    /// Individual corrupted/missing keys fall back to English; catastrophically incomplete output throws.
    /// </summary>
    public Dictionary<string, string> ValidateAndRepair(
        IReadOnlyDictionary<string, string> candidate,
        string targetTag)
    {
        var merged = new Dictionary<string, string>(_englishFlat.Count, StringComparer.Ordinal);
        int acceptedCount = 0;

        foreach (string key in _englishKeys)
        {
            string sourceValue = _englishFlat[key];
            if (candidate.TryGetValue(key, out string? translatedValue) &&
                !string.IsNullOrWhiteSpace(translatedValue) &&
                PlaceholdersMatch(sourceValue, translatedValue))
            {
                merged[key] = translatedValue;
                acceptedCount++;
            }
            else
            {
                merged[key] = sourceValue;
            }
        }

        double coverage = _englishKeys.Count == 0 ? 1.0 : (double)acceptedCount / _englishKeys.Count;
        if (coverage < MinAcceptedKeyCoverage)
        {
            _logger.LogWarning(
                "Translation for {Lang} rejected due to low valid key coverage: {Coverage:P1} ({Accepted}/{Total}).",
                targetTag, coverage, acceptedCount, _englishKeys.Count);
            throw new GeminiException(
                ErrorCodes.TranslationFailed,
                $"Translation quality check failed for '{targetTag}'.",
                StatusCodes.Status502BadGateway);
        }

        return merged;
    }

    public static bool PlaceholdersMatch(string source, string translated)
    {
        var srcTokens = PlaceholderRegex().Matches(source).Select(m => m.Value).OrderBy(v => v, StringComparer.Ordinal).ToArray();
        var dstTokens = PlaceholderRegex().Matches(translated).Select(m => m.Value).OrderBy(v => v, StringComparer.Ordinal).ToArray();
        return srcTokens.SequenceEqual(dstTokens, StringComparer.Ordinal);
    }

    private bool TryGetBaseLocale(string normalized, out string rawJson)
    {
        if (_baseRawJson.TryGetValue(normalized, out rawJson!))
        {
            return true;
        }

        string primary = normalized.Split('-')[0];
        return _baseRawJson.TryGetValue(primary, out rawJson!);
    }

    private JsonObject UnflattenLikeEnglish(IReadOnlyDictionary<string, string> flatValues)
    {
        var root = JsonNode.Parse(_englishNestedRaw)!.AsObject();
        ApplyFlatValues(root, string.Empty, flatValues);
        return root;
    }

    private static void Flatten(JsonObject obj, string prefix, Dictionary<string, string> target)
    {
        foreach (var kvp in obj)
        {
            string key = string.IsNullOrEmpty(prefix) ? kvp.Key : $"{prefix}.{kvp.Key}";
            if (kvp.Value is JsonObject childObj)
            {
                Flatten(childObj, key, target);
            }
            else if (kvp.Value is JsonValue val && val.TryGetValue<string>(out string? str))
            {
                target[key] = str;
            }
        }
    }

    private static void ApplyFlatValues(JsonObject obj, string prefix, IReadOnlyDictionary<string, string> values)
    {
        foreach (var key in obj.Select(k => k.Key).ToList())
        {
            string fullKey = string.IsNullOrEmpty(prefix) ? key : $"{prefix}.{key}";
            var node = obj[key];
            if (node is JsonObject childObj)
            {
                ApplyFlatValues(childObj, fullKey, values);
            }
            else if (values.TryGetValue(fullKey, out string? replacement))
            {
                obj[key] = replacement;
            }
        }
    }

    private static string ResolveLocalesDirectory()
    {
        string outputPath = Path.Combine(AppContext.BaseDirectory, "i18n", "locales");
        if (Directory.Exists(outputPath))
        {
            return outputPath;
        }

        return Path.Combine(Directory.GetCurrentDirectory(), "i18n", "locales");
    }

    private static string NormalizeSubtag(string raw)
    {
        string clean = raw.Trim().Replace('_', '-');
        var parts = clean.Split('-', StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length == 0)
        {
            return clean.ToLowerInvariant();
        }

        parts[0] = parts[0].ToLowerInvariant();
        for (int i = 1; i < parts.Length; i++)
        {
            if (parts[i].Length == 2)
            {
                parts[i] = parts[i].ToUpperInvariant();
            }
            else if (parts[i].Length == 4)
            {
                parts[i] = char.ToUpperInvariant(parts[i][0]) + parts[i][1..].ToLowerInvariant();
            }
            else
            {
                parts[i] = parts[i].ToLowerInvariant();
            }
        }

        return string.Join('-', parts);
    }

    private static string StripMarkdownFence(string raw)
    {
        string trimmed = raw.Trim();
        if (trimmed.StartsWith("```", StringComparison.Ordinal))
        {
            int firstNewline = trimmed.IndexOf('\n');
            if (firstNewline >= 0)
            {
                trimmed = trimmed[(firstNewline + 1)..];
            }

            if (trimmed.EndsWith("```", StringComparison.Ordinal))
            {
                trimmed = trimmed[..^3];
            }
        }

        return trimmed.Trim();
    }

    public void Dispose()
    {
        _cache.Dispose();
        foreach (var sem in _locks.Values)
        {
            sem.Dispose();
        }
    }

    [GeneratedRegex(@"^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8}){0,2}$")]
    private static partial Regex Bcp47Regex();

    [GeneratedRegex(@"\{\{[a-zA-Z0-9_]+\}\}")]
    private static partial Regex PlaceholderRegex();
}
