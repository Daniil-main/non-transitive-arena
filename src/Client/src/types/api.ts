export type GameOutcome = 'win' | 'lose' | 'draw';

export interface GameLimits {
  minMoves: number;
  maxMoves: number;
  maxMoveNameLength: number;
  maxRandomNamesPerRequest: number;
}

export interface FeatureFlags {
  aiEnabled: boolean;
  dynamicTranslationEnabled: boolean;
}

export interface DefaultConfigResponse {
  defaultMoves: string[];
  limits: GameLimits;
  features: FeatureFlags;
  baseLanguages: string[];
}

export interface RandomNamesResponse {
  names: string[];
  localeUsed: string;
}

export interface StartGameResponse {
  roundId: string;
  hmac: string;
  moveCount: number;
}

export interface PlayMoveResponse {
  roundId: string;
  result: GameOutcome;
  playerMove: string;
  playerMoveIndex: number;
  computerMove: string;
  computerMoveIndex: number;
  secretKey: string;
  message: string;
  hmac: string;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: Record<string, unknown> | null;
}

export interface AssistantChatMessageDto {
  role: 'user' | 'assistant';
  content: string;
}

export interface LastRoundContextDto {
  playerMove: string;
  computerMove: string;
  result: GameOutcome;
}

export interface AssistantAskRequest {
  moves: string[];
  question: string;
  language: string;
  history: AssistantChatMessageDto[];
  lastRound?: LastRoundContextDto | null;
}

export interface AssistantAskResponse {
  answer: string;
  usedTools: boolean;
  toolsInvoked: string[];
  mode: 'summary' | 'tools' | string;
}

export type TranslationSource = 'base' | 'cache' | 'gemini';

export interface TranslationMeta {
  language: string;
  normalized: string;
  source: TranslationSource;
  isRtl: boolean;
}
