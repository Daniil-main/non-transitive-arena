using System.Text.Json.Nodes;

namespace Server.Models;

public sealed record TranslationResult(
    string Language,
    JsonObject Bundle,
    string Source,
    bool IsRtl);
