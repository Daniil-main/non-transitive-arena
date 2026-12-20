using System.Text.Json;
using System.Text.Json.Serialization;

namespace Server.Services.Gemini;

public sealed record GeminiGenerateRequest(
    [property: JsonPropertyName("contents")] IReadOnlyList<GeminiContent> Contents,
    [property: JsonPropertyName("systemInstruction")]
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    GeminiContent? SystemInstruction = null,
    [property: JsonPropertyName("tools")]
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    IReadOnlyList<GeminiTool>? Tools = null,
    [property: JsonPropertyName("generationConfig")]
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    GeminiGenerationConfig? GenerationConfig = null);

public sealed record GeminiContent(
    [property: JsonPropertyName("role")]
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    string? Role,
    [property: JsonPropertyName("parts")] IReadOnlyList<JsonElement> Parts);

public sealed record GeminiTool(
    [property: JsonPropertyName("functionDeclarations")] IReadOnlyList<GeminiFunctionDeclaration> FunctionDeclarations);

public sealed record GeminiFunctionDeclaration(
    [property: JsonPropertyName("name")] string Name,
    [property: JsonPropertyName("description")] string Description,
    [property: JsonPropertyName("parameters")] JsonElement Parameters);

public sealed record GeminiGenerationConfig(
    [property: JsonPropertyName("temperature")]
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    double? Temperature = null,
    [property: JsonPropertyName("responseMimeType")]
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    string? ResponseMimeType = null,
    [property: JsonPropertyName("maxOutputTokens")]
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    int? MaxOutputTokens = null);

public sealed record GeminiFunctionCall(
    string Name,
    JsonElement Args);

public sealed record GeminiGenerateResponse(
    GeminiContent? CandidateContent,
    string? Text,
    IReadOnlyList<GeminiFunctionCall> FunctionCalls,
    string? FinishReason);
