import type {
  Cell,
  Clue,
  Config,
  Grid,
  ValidationError,
  ValidationResult,
} from "./types";

/** Constructs a grid from the provided config. */
export function makeGrid(config: Config): Grid {
  function makeClueArray(): Clue[] {
    return Array.from({ length: config.size }, () => {
      return { count: null, error: false };
    });
  }

  const clues = {
    top: makeClueArray(),
    bottom: makeClueArray(),
    left: makeClueArray(),
    right: makeClueArray(),
  };

  const cells: Cell[][] = Array.from({ length: config.size }, () =>
    Array.from({ length: config.size }, () => {
      return {
        fixed: false,
        value: [],
        error: false,
      };
    }),
  );

  for (const c of config.constraints) {
    if (c.kind === "edge") {
      clues[c.side][c.index].count = c.value;
    } else if (c.kind == "cell") {
      const cell = cells[c.row][c.col];
      cell.value = [c.value];
      cell.fixed = true;
    }
  }

  return {
    size: config.size,
    clues,
    cells,
  };
}

/** Clones a grid. */
export function cloneGrid(grid: Grid) {
  return {
    ...grid,
    cells: grid.cells.map((row) => row.map((cell) => ({ ...cell }))),
    clues: {
      ...grid.clues,
      top: grid.clues.top.map((clue) => ({ ...clue })),
      bottom: grid.clues.bottom.map((clue) => ({ ...clue })),
      left: grid.clues.left.map((clue) => ({ ...clue })),
      right: grid.clues.right.map((clue) => ({ ...clue })),
    },
  };
}

/** Returns true if a clue is violated. */
function clueIsViolated(clue: Clue, line: number[]): boolean {
  if (clue.count === null) {
    return false;
  }
  let max = 0;
  let visible = 0;
  for (const value of line) {
    if (value > max) {
      visible++;
      max = value;
    }
  }
  return visible != clue.count;
}

export function errorToKey(e: ValidationError): string {
  switch (e.kind) {
    case "cell":
      return `${e.kind}-${e.row}-${e.col}`;
    case "clue":
      return `${e.kind}-${e.side}-${e.index}`;
  }
}

/**
 * Validates that a partially-solved grid is consistent with all constraints,
 * marking cells and clues with errors.
 */
export function validateGrid(grid: Grid): ValidationResult {
  const result: ValidationResult = {
    solved: true,
    errorKeys: new Set(),
  };

  for (let row = 0; row < grid.size; row++) {
    const line: number[] = new Array();
    const seen: Map<number, number> = new Map();
    let complete = true;
    for (let col = 0; col < grid.size; col++) {
      const cell = grid.cells[row][col];
      if (cell.value.length != 1) {
        complete = false;
        result.solved = false;
        continue;
      }
      const value = cell.value[0];
      line.push(value);
      const prevCol = seen.get(value);
      if (prevCol === undefined) {
        seen.set(value, col);
        continue;
      }
      result.errorKeys.add(errorToKey({ kind: "cell", row, col }));
      result.errorKeys.add(errorToKey({ kind: "cell", row, col: prevCol }));
      result.solved = false;
    }
    if (complete) {
      if (clueIsViolated(grid.clues.left[row], line)) {
        result.errorKeys.add(
          errorToKey({ kind: "clue", side: "left", index: row }),
        );
        result.solved = false;
      }
      line.reverse();
      if (clueIsViolated(grid.clues.right[row], line)) {
        result.errorKeys.add(
          errorToKey({ kind: "clue", side: "right", index: row }),
        );
        result.solved = false;
      }
    }
  }

  for (let col = 0; col < grid.size; col++) {
    const line: number[] = new Array();
    const seen: Map<number, number> = new Map();
    let complete = true;
    for (let row = 0; row < grid.size; row++) {
      const cell = grid.cells[row][col];
      if (cell.value.length != 1) {
        complete = false;
        result.solved = false;
        continue;
      }
      const value = cell.value[0];
      line.push(value);
      const prevRow = seen.get(value);
      if (prevRow === undefined) {
        seen.set(value, row);
        continue;
      }
      result.errorKeys.add(errorToKey({ kind: "cell", row, col }));
      result.errorKeys.add(errorToKey({ kind: "cell", row: prevRow, col }));
      result.solved = false;
    }
    if (complete) {
      if (clueIsViolated(grid.clues.top[col], line)) {
        result.errorKeys.add(
          errorToKey({ kind: "clue", side: "top", index: col }),
        );
        result.solved = false;
      }
      line.reverse();
      if (clueIsViolated(grid.clues.bottom[col], line)) {
        result.errorKeys.add(
          errorToKey({ kind: "clue", side: "bottom", index: col }),
        );
        result.solved = false;
      }
    }
  }

  return result;
}

/**
 * Validates that a partially-solved grid does not contradict the solution.
 */
export function validateAgainstSolution(
  grid: Grid,
  solution: Cell[][],
): ValidationResult {
  const result: ValidationResult = {
    solved: true,
    errorKeys: new Set(),
  };
  for (let col = 0; col < grid.size; col++) {
    for (let row = 0; row < grid.size; row++) {
      const value = solution[row][col].value[0]!;
      const cell = grid.cells[row][col];
      if (!cell.value.includes(value)) {
        if (cell.value.length > 0) {
          result.errorKeys.add(errorToKey({ kind: "cell", row, col }));
        }
        result.solved = false;
      }
    }
  }
  return result;
}
