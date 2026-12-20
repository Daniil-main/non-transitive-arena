import type {
  ApiErrorPayload,
  AssistantAskRequest,
  AssistantAskResponse,
  DefaultConfigResponse,
  PlayMoveResponse,
  RandomNamesResponse,
  StartGameResponse,
} from '../types/api.ts';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, unknown> | null;

  constructor(status: number, code: string, message: string, details?: Record<string, unknown> | null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Network request failed.');
  }

  const text = await response.text();
  if (!response.ok) {
    try {
      const payload = JSON.parse(text) as Partial<ApiErrorPayload>;
      throw new ApiError(
        response.status,
        typeof payload.code === 'string' ? payload.code : 'NETWORK_ERROR',
        typeof payload.message === 'string' ? payload.message : response.statusText,
        payload.details ?? null,
      );
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw new ApiError(response.status, 'NETWORK_ERROR', response.statusText || 'Request failed.');
    }
  }

  return JSON.parse(text) as T;
}

export function fetchDefaultConfig(): Promise<DefaultConfigResponse> {
  return requestJson<DefaultConfigResponse>('/api/config/default');
}

export function fetchRandomMoveNames(
  count: number,
  existingNames: string[],
  acceptLanguage: string,
): Promise<RandomNamesResponse> {
  return requestJson<RandomNamesResponse>('/api/config/random-names', {
    method: 'POST',
    headers: { 'Accept-Language': acceptLanguage },
    body: JSON.stringify({ count, existingNames }),
  });
}

export function startGameRound(moves: string[]): Promise<StartGameResponse> {
  return requestJson<StartGameResponse>('/api/game/start', {
    method: 'POST',
    body: JSON.stringify({ moves }),
  });
}

export function playGameMove(roundId: string, playerMoveIndex: number): Promise<PlayMoveResponse> {
  return requestJson<PlayMoveResponse>('/api/game/play', {
    method: 'POST',
    body: JSON.stringify({ roundId, playerMoveIndex }),
  });
}

export function askAssistant(payload: AssistantAskRequest): Promise<AssistantAskResponse> {
  return requestJson<AssistantAskResponse>('/api/assistant/ask', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
