namespace Server.Models;

public static class ErrorCodes
{
    public const string MinMovesRequired = "MIN_MOVES_REQUIRED";
    public const string MaxMovesExceeded = "MAX_MOVES_EXCEEDED";
    public const string InvalidOddCount = "INVALID_ODD_COUNT";
    public const string EmptyMoveName = "EMPTY_MOVE_NAME";
    public const string InvalidMoveName = "INVALID_MOVE_NAME";
    public const string MoveNameTooLong = "MOVE_NAME_TOO_LONG";
    public const string DuplicateMoveName = "DUPLICATE_MOVE_NAME";
    public const string InvalidRandomNameCount = "INVALID_RANDOM_NAME_COUNT";
    public const string RoundExpired = "ROUND_EXPIRED";
    public const string InvalidMoveIndex = "INVALID_MOVE_INDEX";
    public const string AiDisabled = "AI_DISABLED";
    public const string NotFound = "NOT_FOUND";
    public const string InvalidQuestion = "INVALID_QUESTION";
    public const string InvalidLanguage = "INVALID_LANGUAGE";
    public const string InvalidLastRound = "INVALID_LAST_ROUND";
    public const string RateLimited = "RATE_LIMITED";
    public const string AiError = "AI_ERROR";
    public const string TranslationFailed = "TRANSLATION_FAILED";
}
