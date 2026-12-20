namespace Server.Services.MoveNames;

public sealed record GeneratedMoveNamesResult(
    IReadOnlyList<string> Names,
    string LocaleUsed);

public interface IMoveNameGenerator
{
    GeneratedMoveNamesResult GenerateUniqueNames(
        int count,
        IReadOnlyCollection<string>? existingNames,
        string? requestedLocale,
        int? seed = null);
}
