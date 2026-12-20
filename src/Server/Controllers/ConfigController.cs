using System.Globalization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Server.Configuration;
using Server.Models;
using Server.Services.Game;
using Server.Services.MoveNames;

namespace Server.Controllers;

[ApiController]
[Route("api/config")]
public sealed class ConfigController : ControllerBase
{
    private readonly IGameRulesEngine _rulesEngine;
    private readonly IMoveNameGenerator _nameGenerator;
    private readonly GameOptions _gameOptions;
    private readonly TranslationOptions _translationOptions;
    private readonly GeminiOptions _geminiOptions;

    public ConfigController(
        IGameRulesEngine rulesEngine,
        IMoveNameGenerator nameGenerator,
        IOptions<GameOptions> gameOptions,
        IOptions<TranslationOptions> translationOptions,
        IOptions<GeminiOptions> geminiOptions)
    {
        _rulesEngine = rulesEngine;
        _nameGenerator = nameGenerator;
        _gameOptions = gameOptions.Value;
        _translationOptions = translationOptions.Value;
        _geminiOptions = geminiOptions.Value;
    }

    [HttpGet("default")]
    [ProducesResponseType<DefaultConfigResponse>(StatusCodes.Status200OK)]
    public ActionResult<DefaultConfigResponse> GetDefault()
    {
        bool geminiEnabled = _geminiOptions.IsConfigured;

        var response = new DefaultConfigResponse(
            DefaultMoves: _rulesEngine.DefaultMoves,
            Limits: new GameLimitsDto(
                MinMoves: GameRulesEngine.MinMoves,
                MaxMoves: _gameOptions.MaxMoves,
                MaxMoveNameLength: _gameOptions.MaxMoveNameLength,
                MaxRandomNamesPerRequest: _gameOptions.MaxRandomNamesPerRequest),
            Features: new FeatureFlagsDto(
                AiEnabled: geminiEnabled,
                DynamicTranslationEnabled: geminiEnabled),
            BaseLanguages: _translationOptions.BaseLanguages);

        return Ok(response);
    }

    [HttpPost("random-names")]
    [ProducesResponseType<RandomNamesResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    public ActionResult<RandomNamesResponse> GenerateRandomNames([FromBody] RandomNamesRequest request)
    {
        if (request.Count < 1 || request.Count > _gameOptions.MaxRandomNamesPerRequest)
        {
            return BadRequest(new ApiErrorResponse(
                ErrorCodes.InvalidRandomNameCount,
                $"Count must be between 1 and {_gameOptions.MaxRandomNamesPerRequest}.",
                new Dictionary<string, object?>
                {
                    ["min"] = 1,
                    ["max"] = _gameOptions.MaxRandomNamesPerRequest
                }));
        }

        string requestedLocale = CultureInfo.CurrentUICulture.Name;
        var result = _nameGenerator.GenerateUniqueNames(
            request.Count,
            request.ExistingNames,
            requestedLocale);

        return Ok(new RandomNamesResponse(result.Names, result.LocaleUsed));
    }
}
