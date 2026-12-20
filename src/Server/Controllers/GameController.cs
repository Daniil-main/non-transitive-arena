using Microsoft.AspNetCore.Mvc;
using Server.Models;
using Server.Services.Game;

namespace Server.Controllers;

[ApiController]
[Route("api/game")]
public sealed class GameController : ControllerBase
{
    private readonly IGameRulesEngine _rulesEngine;
    private readonly IHmacFairnessService _fairnessService;
    private readonly IRoundStore _roundStore;

    public GameController(
        IGameRulesEngine rulesEngine,
        IHmacFairnessService fairnessService,
        IRoundStore roundStore)
    {
        _rulesEngine = rulesEngine;
        _fairnessService = fairnessService;
        _roundStore = roundStore;
    }

    [HttpPost("start")]
    [ProducesResponseType<StartGameResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    public ActionResult<StartGameResponse> StartRound([FromBody] StartGameRequest request)
    {
        var validation = _rulesEngine.ValidateMoves(request.Moves);
        if (!validation.IsValid)
        {
            return BadRequest(new ApiErrorResponse(
                validation.ErrorCode!,
                validation.ErrorMessage!,
                validation.Details));
        }

        ActiveRound round = _fairnessService.CreateRound(validation.NormalizedMoves);
        _roundStore.Save(round);

        return Ok(new StartGameResponse(
            RoundId: round.RoundId,
            Hmac: round.Hmac,
            MoveCount: round.Moves.Count));
    }

    [HttpPost("play")]
    [ProducesResponseType<PlayMoveResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiErrorResponse>(StatusCodes.Status409Conflict)]
    public ActionResult<PlayMoveResponse> PlayMove([FromBody] PlayMoveRequest request)
    {
        if (!_roundStore.TryConsumeForPlay(
                request.RoundId,
                request.PlayerMoveIndex,
                out ActiveRound? round,
                out string? errorCode,
                out string? errorMessage))
        {
            var error = new ApiErrorResponse(errorCode!, errorMessage!);
            return errorCode == ErrorCodes.RoundExpired ? Conflict(error) : BadRequest(error);
        }

        var outcome = _rulesEngine.Evaluate(
            round!.Moves.Count,
            request.PlayerMoveIndex,
            round.ComputerMoveIndex);

        return Ok(new PlayMoveResponse(
            RoundId: round.RoundId,
            Result: outcome,
            PlayerMove: round.Moves[request.PlayerMoveIndex],
            PlayerMoveIndex: request.PlayerMoveIndex,
            ComputerMove: round.ComputerMove,
            ComputerMoveIndex: round.ComputerMoveIndex,
            SecretKey: round.SecretKey,
            Message: round.ComputerMove,
            Hmac: round.Hmac));
    }
}
