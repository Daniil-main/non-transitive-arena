namespace Server.Services.Gemini;

public sealed class GeminiException : Exception
{
    public string ErrorCode { get; }
    public int HttpStatusCode { get; }

    public GeminiException(string errorCode, string message, int httpStatusCode, Exception? innerException = null)
        : base(message, innerException)
    {
        ErrorCode = errorCode;
        HttpStatusCode = httpStatusCode;
    }
}
