import { z } from "zod";
import type { Grid, ValidationResult } from "./types";

const VERSION = 1;
const MAX_GAMES = 16;
const KEY_PREFIX = "skyscrapers:game:";
const THEME_KEY = "skyscrapers:theme";

export type ThemePreference = "system" | "light" | "dark";

type GameState = {
  grid: Grid;
  undoStack: Grid[];
  redoStack: Grid[];
  hintCount: number;
  cheatCount: number;
  valid?: ValidationResult;
};

type PersistedState = {
  version: typeof VERSION;
  updatedAt: number;
  grid: Grid;
  undoStack: Grid[];
  redoStack: Grid[];
  hintCount: number;
  cheatCount: number;
  valid?: {
    solved: boolean;
    errorKeys: string[];
  };
};

const clueSchema = z.object({
  count: z.number().int().optional(),
});

const cluesSchema = z.object({
  top: z.array(clueSchema),
  bottom: z.array(clueSchema),
  left: z.array(clueSchema),
  right: z.array(clueSchema),
});

const cellSchema = z.object({
  fixed: z.boolean(),
  value: z.array(z.number()),
});

const gridSchema = z
  .object({
    size: z.number().int().positive(),
    clues: cluesSchema,
    cells: z.array(z.array(cellSchema)),
  })
  .refine((grid) => {
    const sides = [grid.clues.top, grid.clues.bottom, grid.clues.left, grid.clues.right];
    return (
      sides.every((side) => side.length === grid.size) &&
      grid.cells.length === grid.size &&
      grid.cells.every((row) => row.length === grid.size)
    );
  });

const validSchema = z.object({
  solved: z.boolean(),
  errorKeys: z.array(z.string()),
});

const persistedSchema = z.object({
  version: z.literal(VERSION),
  // Entries saved before recency tracking default to oldest.
  updatedAt: z.number().default(0),
  grid: gridSchema,
  undoStack: z.array(gridSchema),
  redoStack: z.array(gridSchema),
  hintCount: z.number().int().nonnegative().default(0),
  cheatCount: z.number().int().nonnegative().default(0),
  valid: validSchema.optional(),
});

const timestampSchema = z.object({
  updatedAt: z.number(),
});

function storageKey(config: string): string {
  return `${KEY_PREFIX}${config}`;
}

/** Reads a value from localStorage, treating unavailable storage as empty. */
function readStorage(key: string): string | undefined {
  try {
    // localStorage can be unavailable (privacy settings, sandboxed iframes).
    return globalThis.localStorage.getItem(key) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Loads the saved theme override, defaulting to following the system theme. */
export function loadThemePreference(): ThemePreference {
  const raw = readStorage(THEME_KEY);
  return raw === "light" || raw === "dark" ? raw : "system";
}

/** Saves the theme override; "system" removes the override. */
export function saveThemePreference(preference: ThemePreference): void {
  try {
    if (preference === "system") {
      globalThis.localStorage.removeItem(THEME_KEY);
    } else {
      globalThis.localStorage.setItem(THEME_KEY, preference);
    }
  } catch {
    // Persistence is best effort.
  }
}

function listGameKeys(): string[] {
  const keys: string[] = [];
  try {
    for (let i = 0; i < globalThis.localStorage.length; i++) {
      const key = globalThis.localStorage.key(i);
      if (key?.startsWith(KEY_PREFIX)) {
        keys.push(key);
      }
    }
  } catch {
    // Persistence is best effort.
  }
  return keys;
}

function readUpdatedAt(key: string): number {
  const raw = readStorage(key);
  if (raw === undefined) {
    return 0;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    const result = timestampSchema.safeParse(parsed);
    return result.success ? result.data.updatedAt : 0;
  } catch {
    return 0;
  }
}

/** Orders keys newest first by their saved timestamp. */
function sortByRecency(keys: string[]): string[] {
  return keys
    .map((key) => ({ key, updatedAt: readUpdatedAt(key) }))
    .toSorted((a, b) => b.updatedAt - a.updatedAt)
    .map(({ key }) => key);
}

/** Removes the least recently saved puzzles beyond MAX_GAMES, keeping currentKey. */
function pruneGames(currentKey: string): void {
  try {
    const others = listGameKeys().filter((key) => key !== currentKey);
    if (others.length <= MAX_GAMES - 1) {
      return;
    }
    for (const key of sortByRecency(others).slice(MAX_GAMES - 1)) {
      globalThis.localStorage.removeItem(key);
    }
  } catch {
    // Persistence is best effort.
  }
}

/** Removes the least recently saved puzzle other than currentKey. */
function evictOldestOther(currentKey: string): boolean {
  try {
    const others = listGameKeys().filter((key) => key !== currentKey);
    const oldest = sortByRecency(others).at(-1);
    if (oldest === undefined) {
      return false;
    }
    globalThis.localStorage.removeItem(oldest);
    return true;
  } catch {
    return false;
  }
}

/** Removes any saved state for a puzzle. */
export function clearGameState(config: string): void {
  try {
    globalThis.localStorage.removeItem(storageKey(config));
  } catch {
    // Persistence is best effort.
  }
}

/** Loads saved game state for a puzzle, if it exists and is valid. */
export function loadGameState(config: string): GameState | undefined {
  const raw = readStorage(storageKey(config));
  if (raw === undefined) {
    return undefined;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return undefined;
  }
  const result = persistedSchema.safeParse(parsed);
  if (!result.success) {
    return undefined;
  }

  const { grid, undoStack, redoStack, hintCount, cheatCount, valid } = result.data;
  return {
    grid,
    undoStack,
    redoStack,
    hintCount,
    cheatCount,
    valid: valid
      ? {
          solved: valid.solved,
          errorKeys: new Set(valid.errorKeys),
        }
      : undefined,
  };
}

function tryWrite(key: string, state: GameState, includeHistory: boolean): boolean {
  const valid: PersistedState["valid"] = state.valid
    ? { solved: state.valid.solved, errorKeys: [...state.valid.errorKeys] }
    : undefined;
  try {
    globalThis.localStorage.setItem(
      key,
      JSON.stringify({
        version: VERSION,
        updatedAt: Date.now(),
        grid: state.grid,
        undoStack: includeHistory ? state.undoStack : [state.grid],
        redoStack: includeHistory ? state.redoStack : [],
        hintCount: state.hintCount,
        cheatCount: state.cheatCount,
        valid,
      } satisfies PersistedState),
    );
    return true;
  } catch {
    return false;
  }
}

/** Saves game state for a puzzle, dropping history or old puzzles if storage is full. */
export function saveGameState(config: string, state: GameState): void {
  const key = storageKey(config);
  let saved = tryWrite(key, state, true) || tryWrite(key, state, false);
  while (!saved && evictOldestOther(key)) {
    saved = tryWrite(key, state, true) || tryWrite(key, state, false);
  }
  if (saved) {
    pruneGames(key);
  }
}
