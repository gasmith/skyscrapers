import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  clearGameState,
  loadGameState,
  loadThemePreference,
  saveGameState,
  saveThemePreference,
} from "./storage";
import type { Grid } from "./types";

function makeGrid(): Grid {
  return {
    size: 2,
    clues: {
      top: [{}, {}],
      bottom: [{}, {}],
      left: [{}, {}],
      right: [{}, {}],
    },
    cells: [
      [
        { fixed: true, value: [1] },
        { fixed: false, value: [] },
      ],
      [
        { fixed: false, value: [2, 1] },
        { fixed: false, value: [] },
      ],
    ],
  };
}

function makeStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
    clear: () => {
      data.clear();
    },
    key: (index: number) => [...data.keys()][index] ?? null,
    get length() {
      return data.size;
    },
  };
}

let storage: ReturnType<typeof makeStorage>;

function gameKeys(): string[] {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith("skyscrapers:game:")) {
      keys.push(key);
    }
  }
  return keys;
}

function savePuzzle(config: string): void {
  const grid = makeGrid();
  saveGameState(config, {
    grid,
    undoStack: [grid],
    redoStack: [],
    hintCount: 0,
    cheatCount: 0,
  });
}

beforeEach(() => {
  storage = makeStorage();
  vi.stubGlobal("localStorage", storage);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("game storage", () => {
  test("round-trips the grid, history, validation, hint count, and cheat count", () => {
    const grid = makeGrid();
    const undoStack = [makeGrid(), grid];
    const redoStack = [makeGrid()];
    saveGameState("s2", {
      grid,
      undoStack,
      redoStack,
      hintCount: 3,
      cheatCount: 2,
      valid: { solved: false, errorKeys: new Set(["cell-0-1"]) },
    });

    const loaded = loadGameState("s2");
    expect(loaded).toBeDefined();
    expect(loaded!.grid).toStrictEqual(grid);
    expect(loaded!.undoStack).toStrictEqual(undoStack);
    expect(loaded!.redoStack).toStrictEqual(redoStack);
    expect(loaded!.hintCount).toBe(3);
    expect(loaded!.cheatCount).toBe(2);
    expect(loaded!.valid?.solved).toBe(false);
    expect(loaded!.valid?.errorKeys).toStrictEqual(new Set(["cell-0-1"]));
  });

  test("defaults optional tracking fields for older saved states", () => {
    const grid = makeGrid();
    storage.setItem(
      "skyscrapers:game:s2",
      JSON.stringify({
        version: 1,
        updatedAt: 1,
        grid,
        undoStack: [grid],
        redoStack: [],
      }),
    );
    const loaded = loadGameState("s2");
    expect(loaded?.hintCount).toBe(0);
    expect(loaded?.cheatCount).toBe(0);
  });

  test("keeps puzzles separate", () => {
    savePuzzle("s2");
    expect(loadGameState("s3")).toBeUndefined();
  });

  test("clears one saved puzzle without affecting others", () => {
    savePuzzle("s2");
    savePuzzle("s3");
    clearGameState("s2");
    expect(loadGameState("s2")).toBeUndefined();
    expect(loadGameState("s3")).toBeDefined();
  });

  test("does not throw when clearing with unavailable storage", () => {
    vi.stubGlobal("localStorage", {
      removeItem: () => {
        throw new Error("blocked");
      },
    });
    expect(() => clearGameState("s2")).not.toThrow();
  });

  test("keeps at most 16 puzzles, dropping the oldest", () => {
    let now = 0;
    vi.spyOn(Date, "now").mockImplementation(() => ++now);
    for (let i = 0; i < 20; i++) {
      savePuzzle(`s2-${i}`);
    }

    const keys = gameKeys();
    expect(keys).toHaveLength(16);
    expect(keys).not.toContain("skyscrapers:game:s2-2");
    expect(keys).not.toContain("skyscrapers:game:s2-3");
    expect(keys).toContain("skyscrapers:game:s2-4");
    expect(keys).toContain("skyscrapers:game:s2-19");
  });

  test("treats re-saved puzzles as most recent", () => {
    let now = 0;
    vi.spyOn(Date, "now").mockImplementation(() => ++now);
    for (let i = 0; i < 16; i++) {
      savePuzzle(`s2-${i}`);
    }
    savePuzzle("s2-0");
    savePuzzle("s2-16");

    const keys = gameKeys();
    expect(keys).toHaveLength(16);
    expect(keys).toContain("skyscrapers:game:s2-0");
    expect(keys).not.toContain("skyscrapers:game:s2-1");
    expect(keys).toContain("skyscrapers:game:s2-16");
  });

  test("ignores missing, corrupt, or outdated state", () => {
    expect(loadGameState("s2")).toBeUndefined();

    storage.setItem("skyscrapers:game:s2", "{");
    expect(loadGameState("s2")).toBeUndefined();

    storage.setItem("skyscrapers:game:s2", JSON.stringify({ version: 999, grid: makeGrid() }));
    expect(loadGameState("s2")).toBeUndefined();

    storage.setItem("skyscrapers:game:s2", JSON.stringify({ version: 1, grid: { size: 2 } }));
    expect(loadGameState("s2")).toBeUndefined();
  });

  test("rejects grids with inconsistent dimensions", () => {
    const grid = makeGrid();
    storage.setItem(
      "skyscrapers:game:s2",
      JSON.stringify({
        version: 1,
        grid: { ...grid, cells: [grid.cells[0]] },
        undoStack: [grid],
        redoStack: [],
      }),
    );
    expect(loadGameState("s2")).toBeUndefined();
  });

  test("drops history when the full save does not fit", () => {
    const grid = makeGrid();
    const originalSetItem = storage.setItem;
    let attempts = 0;
    storage.setItem = (key, value) => {
      attempts++;
      if (attempts === 1) {
        throw new Error("quota");
      }
      originalSetItem(key, value);
    };
    saveGameState("s2", {
      grid,
      undoStack: [makeGrid(), grid],
      redoStack: [makeGrid()],
      hintCount: 2,
      cheatCount: 1,
    });

    const loaded = loadGameState("s2");
    expect(loaded?.grid).toStrictEqual(grid);
    expect(loaded?.undoStack).toStrictEqual([grid]);
    expect(loaded?.redoStack).toStrictEqual([]);
    expect(loaded?.hintCount).toBe(2);
    expect(loaded?.cheatCount).toBe(1);
  });

  test("stores and clears the theme override", () => {
    expect(loadThemePreference()).toBe("system");

    saveThemePreference("dark");
    expect(loadThemePreference()).toBe("dark");
    expect(storage.getItem("skyscrapers:theme")).toBe("dark");

    saveThemePreference("light");
    expect(loadThemePreference()).toBe("light");

    saveThemePreference("system");
    expect(loadThemePreference()).toBe("system");
    expect(storage.getItem("skyscrapers:theme")).toBeNull();
  });

  test("ignores invalid or unavailable theme storage", () => {
    storage.setItem("skyscrapers:theme", "sepia");
    expect(loadThemePreference()).toBe("system");

    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
      clear: () => undefined,
      key: () => null,
      length: 0,
    });
    expect(loadThemePreference()).toBe("system");
    expect(() => saveThemePreference("light")).not.toThrow();
  });

  test("does not throw when storage is unavailable", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
      clear: () => undefined,
      key: () => null,
      length: 0,
    });

    const grid = makeGrid();
    expect(() =>
      saveGameState("s2", {
        grid,
        undoStack: [grid],
        redoStack: [],
        hintCount: 0,
        cheatCount: 0,
      }),
    ).not.toThrow();
    expect(loadGameState("s2")).toBeUndefined();
  });
});
