using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Server.Models;
using Server.Services.Gemini;
using Server.Services.Translation;

namespace Server.Controllers;

[ApiController]
[Route("api/i18n")]
public sealed class I18nController : ControllerBase
{
    private readonly IUiTranslationService _translationService;

    public I18nController(IUiTranslationService translationService)
    {
        _translationService = translationService;
    }

    [HttpGet("translations/{lang}")]
    [EnableRateLimiting("translation")]
    [Produces("application/json")]
    public async Task<IActionResult> GetTranslations(string lang, CancellationToken cancellationToken)
    {
        try
        {
            TranslationResult result = await _translationService.GetTranslationsAsync(lang, cancellationToken);
            Response.Headers["X-Translation-Source"] = result.Source;
            Response.Headers["X-Language-Rtl"] = result.IsRtl ? "true" : "false";
            Response.Headers["X-Language-Normalized"] = result.Language;

            Response.Headers.CacheControl = result.Source == "base"
                ? "public, max-age=3600"
                : "private, max-age=1800";

            return Content(result.Bundle.ToJsonString(), "application/json; charset=utf-8");
        }
        catch (GeminiException ex)
        {
            return StatusCode(ex.HttpStatusCode, new ApiErrorResponse(ex.ErrorCode, ex.Message));
        }
    }
}
