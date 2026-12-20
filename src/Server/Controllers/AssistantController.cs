using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Server.Models;
using Server.Services.Assistant;
using Server.Services.Gemini;

namespace Server.Controllers;

[ApiController]
[Route("api/assistant")]
public sealed class AssistantController : ControllerBase
{
    private readonly IAssistantService _assistantService;

    public AssistantController(IAssistantService assistantService)
    {
        _assistantService = assistantService;
    }

    [HttpPost("ask")]
    [EnableRateLimiting("assistant")]
    [ProducesResponseType<AssistantAskResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status429TooManyRequests)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<AssistantAskResponse>> Ask(
        [FromBody] AssistantAskRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            AssistantAskResponse response = await _assistantService.AskAsync(request, cancellationToken);
            return Ok(response);
        }
        catch (GeminiException ex)
        {
            return StatusCode(ex.HttpStatusCode, new ApiErrorResponse(ex.ErrorCode, ex.Message));
        }
    }
}
