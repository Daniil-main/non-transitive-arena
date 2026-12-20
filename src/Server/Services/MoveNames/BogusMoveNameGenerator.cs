using System.Globalization;
using System.Text.RegularExpressions;
using Bogus;
using Microsoft.Extensions.Options;
using Server.Configuration;

namespace Server.Services.MoveNames;

/// <summary>
/// Generates unique, human-friendly move names using Bogus datasets (never a hardcoded server word list).
/// Register as Scoped/Transient because Bogus.Faker is not thread-safe.
/// </summary>
public sealed partial class BogusMoveNameGenerator : IMoveNameGenerator
{
    private const int SingleWordMaxAttemptsPerItem = 24;
    private const int CompoundMaxAttemptsPerItem = 40;

    private static readonly Dictionary<string, string> s_localeAliases = new(StringComparer.OrdinalIgnoreCase)
    {
        ["en"] = "en",
        ["ru"] = "ru",
        ["de"] = "de",
        ["fr"] = "fr",
        ["es"] = "es",
        ["it"] = "it",
        ["nl"] = "nl",
        ["pl"] = "pl",
        ["uk"] = "uk",
        ["tr"] = "tr",
        ["ja"] = "ja",
        ["ko"] = "ko",
        ["sv"] = "sv",
        ["fi"] = "fi",
        ["el"] = "el",
        ["ro"] = "ro",
        ["sk"] = "sk",
        ["cz"] = "cz",
        ["cs"] = "cz",
        ["hr"] = "hr",
        ["lv"] = "lv",
        ["az"] = "az",
        ["fa"] = "fa",
        ["vi"] = "vi",
        ["pt-br"] = "pt_BR",
        ["pt_br"] = "pt_BR",
        ["pt-pt"] = "pt_PT",
        ["pt_pt"] = "pt_PT",
        ["pt"] = "pt_BR",
        ["zh-cn"] = "zh_CN",
        ["zh-hans"] = "zh_CN",
        ["zh"] = "zh_CN",
        ["zh-tw"] = "zh_TW",
        ["zh-hant"] = "zh_TW",
        ["nb"] = "nb_NO",
        ["nb-no"] = "nb_NO",
        ["no"] = "nb_NO",
        ["id"] = "id_ID",
        ["id-id"] = "id_ID",
        ["ar"] = "ar",
        ["af"] = "af_ZA",
        ["af-za"] = "af_ZA",
        ["ka"] = "ge",
        ["ge"] = "ge"
    };

    private readonly int _maxNameLength;

    public BogusMoveNameGenerator(IOptions<GameOptions> gameOptions)
    {
        _maxNameLength = Math.Max(12, gameOptions.Value.MaxMoveNameLength);
    }

    public GeneratedMoveNamesResult GenerateUniqueNames(
        int count,
        IReadOnlyCollection<string>? existingNames,
        string? requestedLocale,
        int? seed = null)
    {
        if (count < 1)
        {
            throw new ArgumentOutOfRangeException(nameof(count), "Count must be at least 1.");
        }

        var (faker, localeUsed) = CreateFaker(requestedLocale);

        // Set instance-level Randomizer instead of static Randomizer.Seed to stay safe under parallel execution.
        if (seed.HasValue)
        {
            faker.Random = new Randomizer(seed.Value);
        }

        var formatCulture = GetFormattingCulture(localeUsed);
        var used = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        if (existingNames is not null)
        {
            foreach (var existing in existingNames)
            {
                if (!string.IsNullOrWhiteSpace(existing))
                {
                    used.Add(existing.Trim());
                }
            }
        }

        var generated = new List<string>(count);

        for (int i = 0; i < count; i++)
        {
            string? picked = null;

            // Phase 1: concise single-token / short game-like names
            for (int attempt = 0; attempt < SingleWordMaxAttemptsPerItem; attempt++)
            {
                string candidate = Sanitize(PickSingleCandidate(faker), formatCulture);
                if (IsAcceptable(candidate) && used.Add(candidate))
                {
                    picked = candidate;
                    break;
                }
            }

            // Phase 2: compound "Adjective + Noun" fallback when single pool is saturated
            if (picked is null)
            {
                for (int attempt = 0; attempt < CompoundMaxAttemptsPerItem; attempt++)
                {
                    string candidate = Sanitize(PickCompoundCandidate(faker), formatCulture);
                    if (IsAcceptable(candidate) && used.Add(candidate))
                    {
                        picked = candidate;
                        break;
                    }
                }
            }

            // Phase 3: guaranteed-termination numeric suffix fallback
            if (picked is null)
            {
                string baseWord = Sanitize(PickCompoundCandidate(faker), formatCulture);
                if (!IsAcceptable(baseWord))
                {
                    baseWord = Sanitize(faker.Hacker.Noun(), formatCulture);
                }

                int suffix = 2;
                while (true)
                {
                    string suffixText = $" {suffix}";
                    int allowedBase = Math.Max(1, _maxNameLength - suffixText.Length);
                    string trimmedBase = baseWord.Length > allowedBase ? baseWord[..allowedBase].TrimEnd() : baseWord;
                    string candidate = $"{trimmedBase}{suffixText}";

                    if (used.Add(candidate))
                    {
                        picked = candidate;
                        break;
                    }

                    suffix++;
                }
            }

            generated.Add(picked);
        }

        return new GeneratedMoveNamesResult(generated, localeUsed);
    }

    private static (Faker Faker, string LocaleUsed) CreateFaker(string? requestedLocale)
    {
        foreach (string candidate in GetLocaleCandidates(requestedLocale))
        {
            try
            {
                var faker = new Faker(candidate);
                // Probe one read so unsupported locale resources fail over cleanly
                _ = faker.Commerce.Color();
                return (faker, candidate);
            }
            catch
            {
                // Fall through to the next candidate or "en"
            }
        }

        return (new Faker("en"), "en");
    }

    private static IEnumerable<string> GetLocaleCandidates(string? requestedLocale)
    {
        if (string.IsNullOrWhiteSpace(requestedLocale))
        {
            yield return "en";
            yield break;
        }

        var yielded = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        string clean = requestedLocale.Trim().Split(',')[0].Split(';')[0].Trim();

        if (s_localeAliases.TryGetValue(clean, out string? exactAlias) && yielded.Add(exactAlias))
        {
            yield return exactAlias;
        }

        int dashIdx = clean.IndexOfAny(['-', '_']);
        if (dashIdx > 0)
        {
            string languageOnly = clean[..dashIdx];
            if (s_localeAliases.TryGetValue(languageOnly, out string? baseAlias) && yielded.Add(baseAlias))
            {
                yield return baseAlias;
            }
        }

        if (yielded.Add("en"))
        {
            yield return "en";
        }
    }

    private static string PickSingleCandidate(Faker faker)
    {
        return faker.Random.Int(0, 3) switch
        {
            0 => faker.Hacker.Noun(),
            1 => faker.Commerce.ProductMaterial(),
            2 => faker.Commerce.Color(),
            _ => faker.Vehicle.Model()
        };
    }

    private static string PickCompoundCandidate(Faker faker)
    {
        string adj = faker.Random.Bool()
            ? faker.Hacker.Adjective()
            : faker.Commerce.ProductAdjective();

        string noun = faker.Random.Bool()
            ? faker.Hacker.Noun()
            : faker.Commerce.ProductMaterial();

        return $"{adj} {noun}";
    }

    private string Sanitize(string? raw, CultureInfo formatCulture)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return string.Empty;
        }

        string collapsed = WhitespaceRegex().Replace(raw.Replace('-', ' ').Trim(), " ");
        string cleaned = new string(collapsed.Where(c => !char.IsControl(c)).ToArray()).Trim();

        if (cleaned.Length == 0)
        {
            return string.Empty;
        }

        string titled = formatCulture.TextInfo.ToTitleCase(cleaned.ToLower(formatCulture));
        return titled.Length > _maxNameLength ? titled[.._maxNameLength].TrimEnd() : titled;
    }

    private bool IsAcceptable(string candidate)
    {
        return candidate.Length >= 2 &&
               candidate.Length <= _maxNameLength &&
               candidate.Any(char.IsLetter);
    }

    private static CultureInfo GetFormattingCulture(string bogusLocale)
    {
        try
        {
            return CultureInfo.GetCultureInfo(bogusLocale.Replace('_', '-'));
        }
        catch (CultureNotFoundException)
        {
            return CultureInfo.InvariantCulture;
        }
    }

    [GeneratedRegex(@"\s+")]
    private static partial Regex WhitespaceRegex();
}
