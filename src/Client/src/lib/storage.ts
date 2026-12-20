const MOVES_KEY = 'nta.moves.v1';
const SCORE_KEY = 'nta.score.v1';
export const LANGUAGE_STORAGE_KEY = 'nta.language';

export function loadSavedMoves(): string[] | null {
  try {
    const raw = window.localStorage.getItem(MOVES_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    if (!parsed.every((item) => typeof item === 'string')) return null;
    return parsed as string[];
  } catch {
    return null;
  }
}

export function saveMoves(moves: string[]): void {
  try {
    window.localStorage.setItem(MOVES_KEY, JSON.stringify(moves));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSavedScore(): void {
  try {
    window.localStorage.removeItem(SCORE_KEY);
  } catch {
    // Ignore storage access errors
  }
}
