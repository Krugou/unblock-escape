import { browserLang, isLang, type Lang } from './i18n.ts';
import type { Move } from './puzzle.ts';

const KEY = 'unblock-escape:v1';

export interface Save {
  /** Fewest moves per solved level, keyed by layout so reordering levels never mixes them up. */
  best: Record<string, number>;
  current: string;
  muted: boolean;
  lang: Lang;
  /** Unfinished attempt at `current`. */
  moves: Move[];
}

export function load(): Save {
  const save: Save = { best: {}, current: '', muted: false, lang: browserLang(), moves: [] };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (raw && typeof raw === 'object') {
      for (const [layout, n] of Object.entries(raw.best ?? {})) {
        if (Number.isInteger(n) && (n as number) > 0) save.best[layout] = n as number;
      }
      if (typeof raw.current === 'string') save.current = raw.current;
      save.muted = raw.muted === true;
      if (isLang(raw.lang)) save.lang = raw.lang;
      if (Array.isArray(raw.moves)) save.moves = raw.moves.filter((m: unknown) => m && typeof m === 'object');
    }
  } catch {
    // Storage blocked or corrupt: play on with a fresh save.
  }
  return save;
}

export function store(save: Save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Private mode or full storage: the game still works, it just won't be remembered.
  }
}
