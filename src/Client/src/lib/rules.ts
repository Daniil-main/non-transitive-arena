import type { GameLimits, GameOutcome } from '../types/api.ts';

export const DEFAULT_LIMITS: GameLimits = {
  minMoves: 3,
  maxMoves: 51,
  maxMoveNameLength: 40,
  maxRandomNamesPerRequest: 50,
};

export interface MoveValidationError {
  code:
    | 'MIN_MOVES_REQUIRED'
    | 'MAX_MOVES_EXCEEDED'
    | 'INVALID_ODD_COUNT'
    | 'EMPTY_MOVE_NAME'
    | 'INVALID_MOVE_NAME'
    | 'MOVE_NAME_TOO_LONG'
    | 'DUPLICATE_MOVE_NAME';
  i18nKey: string;
  params: Record<string, string | number>;
}

export interface LocalValidationResult {
  isValid: boolean;
  normalizedMoves: string[];
  error?: MoveValidationError;
}

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) {
      return true;
    }
  }
  return false;
}

export function validateMovesLocal(
  moves: readonly string[],
  limits: GameLimits = DEFAULT_LIMITS,
): LocalValidationResult {
  if (moves.length < limits.minMoves) {
    return {
      isValid: false,
      normalizedMoves: [],
      error: {
        code: 'MIN_MOVES_REQUIRED',
        i18nKey: 'settings.invalidMin',
        params: { min: limits.minMoves },
      },
    };
  }

  if (moves.length > limits.maxMoves) {
    return {
      isValid: false,
      normalizedMoves: [],
      error: {
        code: 'MAX_MOVES_EXCEEDED',
        i18nKey: 'settings.invalidMax',
        params: { max: limits.maxMoves },
      },
    };
  }

  if (moves.length % 2 === 0) {
    return {
      isValid: false,
      normalizedMoves: [],
      error: {
        code: 'INVALID_ODD_COUNT',
        i18nKey: 'settings.invalidOdd',
        params: { count: moves.length },
      },
    };
  }

  const normalized: string[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < moves.length; i++) {
    const trimmed = moves[i].trim();

    if (trimmed.length === 0) {
      return {
        isValid: false,
        normalizedMoves: [],
        error: {
          code: 'EMPTY_MOVE_NAME',
          i18nKey: 'settings.invalidEmpty',
          params: { index: i + 1 },
        },
      };
    }

    if (hasControlChar(trimmed)) {
      return {
        isValid: false,
        normalizedMoves: [],
        error: {
          code: 'INVALID_MOVE_NAME',
          i18nKey: 'settings.invalidControl',
          params: { index: i + 1 },
        },
      };
    }

    if (trimmed.length > limits.maxMoveNameLength) {
      return {
        isValid: false,
        normalizedMoves: [],
        error: {
          code: 'MOVE_NAME_TOO_LONG',
          i18nKey: 'settings.invalidTooLong',
          params: { max: limits.maxMoveNameLength, index: i + 1 },
        },
      };
    }

    const folded = trimmed.toLowerCase();
    if (seen.has(folded)) {
      return {
        isValid: false,
        normalizedMoves: [],
        error: {
          code: 'DUPLICATE_MOVE_NAME',
          i18nKey: 'settings.invalidDuplicate',
          params: { move: trimmed },
        },
      };
    }

    seen.add(folded);
    normalized.push(trimmed);
  }

  return { isValid: true, normalizedMoves: normalized };
}

export function evaluateMatchup(
  moveCount: number,
  playerIndex: number,
  computerIndex: number,
): GameOutcome {
  if (moveCount < 3 || moveCount % 2 === 0) {
    return 'draw';
  }
  const half = (moveCount - 1) / 2;
  const distance = (playerIndex - computerIndex + moveCount) % moveCount;
  if (distance === 0) return 'draw';
  return distance <= half ? 'win' : 'lose';
}

/** Returns indices of moves beaten by `targetIndex`. */
export function getBeatenIndices(moveCount: number, targetIndex: number): number[] {
  const half = Math.floor((moveCount - 1) / 2);
  const out: number[] = [];
  for (let k = 1; k <= half; k++) {
    out.push((targetIndex - k + moveCount) % moveCount);
  }
  return out;
}

/** Returns indices of moves that beat `targetIndex`. */
export function getCounterIndices(moveCount: number, targetIndex: number): number[] {
  const half = Math.floor((moveCount - 1) / 2);
  const out: number[] = [];
  for (let k = 1; k <= half; k++) {
    out.push((targetIndex + k) % moveCount);
  }
  return out;
}

export function computeOddsPercent(moveCount: number): {
  half: number;
  winLosePct: string;
  drawPct: string;
} {
  const half = Math.floor((moveCount - 1) / 2);
  const winLosePct = ((half / moveCount) * 100).toFixed(2);
  const drawPct = ((1 / moveCount) * 100).toFixed(2);
  return { half, winLosePct, drawPct };
}
