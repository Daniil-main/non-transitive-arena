using Server.Models;

namespace Server.Services.Assistant;

public interface IAssistantService
{
    Task<AssistantAskResponse> AskAsync(
        AssistantAskRequest request,
        CancellationToken cancellationToken = default);
}
