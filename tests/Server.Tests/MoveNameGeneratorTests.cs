using Microsoft.Extensions.Options;
using Server.Configuration;
using Server.Services.MoveNames;

namespace Server.Tests;

public sealed class MoveNameGeneratorTests
{
    private readonly BogusMoveNameGenerator _generator = new(Options.Create(new GameOptions
    {
        MaxMoveNameLength = 40
    }));

    [Fact]
    public void GenerateUniqueNames_ProducesDistinctNonEmptyValidNames()
    {
        var result = _generator.GenerateUniqueNames(
            count: 25,
            existingNames: ["Rock", "Paper", "Scissors"],
            requestedLocale: "en-US",
            seed: 42);

        Assert.Equal(25, result.Names.Count);
        Assert.Equal("en", result.LocaleUsed);

        var all = new HashSet<string>(["Rock", "Paper", "Scissors"], StringComparer.OrdinalIgnoreCase);
        foreach (string name in result.Names)
        {
            Assert.False(string.IsNullOrWhiteSpace(name));
            Assert.InRange(name.Length, 2, 40);
            Assert.DoesNotContain("Untitled", name, StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain("undefined", name, StringComparison.OrdinalIgnoreCase);
            Assert.True(all.Add(name), $"Duplicate name returned: {name}");
        }
    }

    [Fact]
    public void GenerateUniqueNames_IsDeterministicWithSeed()
    {
        var first = _generator.GenerateUniqueNames(10, ["Rock", "Paper", "Scissors"], "en", seed: 1337);
        var second = _generator.GenerateUniqueNames(10, ["Rock", "Paper", "Scissors"], "en", seed: 1337);

        Assert.Equal(first.Names, second.Names);
    }

    [Fact]
    public void GenerateUniqueNames_NormalizesLocaleAndFallsBackToEnglish()
    {
        var ru = _generator.GenerateUniqueNames(5, null, "ru-RU,ru;q=0.9", seed: 7);
        Assert.Equal("ru", ru.LocaleUsed);

        var unknown = _generator.GenerateUniqueNames(5, null, "xx-INVALID", seed: 7);
        Assert.Equal("en", unknown.LocaleUsed);
    }

    [Fact]
    public void GenerateUniqueNames_HandlesLargeBatchWithoutDuplicates()
    {
        var existing = _generator.GenerateUniqueNames(50, ["Rock", "Paper", "Scissors"], "en", seed: 99).Names;
        var next = _generator.GenerateUniqueNames(50, existing.Concat(["Rock", "Paper", "Scissors"]).ToArray(), "en", seed: 100);

        var combined = new HashSet<string>(existing, StringComparer.OrdinalIgnoreCase);
        foreach (string name in next.Names)
        {
            Assert.True(combined.Add(name), $"Collision in large batch: {name}");
            Assert.InRange(name.Length, 2, 40);
        }
    }
}
