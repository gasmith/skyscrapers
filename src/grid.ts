import type { Cell, Clue, Config, Grid } from "./types";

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
    solved: false,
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

/** Validates a clue, or marks it with an error. */
function validateClue(clue: Clue, line: number[]) {
  if (clue.count === null) {
    return;
  }
  let max = 0;
  let visible = 0;
  for (const value of line) {
    if (value > max) {
      visible++;
      max = value;
    }
  }
  clue.error = visible != clue.count;
}

export function clearErrors(grid: Grid) {
  for (let col = 0; col < grid.size; col++) {
    grid.clues.top[col].error = false;
    grid.clues.bottom[col].error = false;
  }
  for (let row = 0; row < grid.size; row++) {
    grid.clues.left[row].error = false;
    grid.clues.right[row].error = false;
    for (let col = 0; col < grid.size; col++) {
      grid.cells[row][col].error = false;
    }
  }
}

/** Validates the grid, marking cells and clues with errors. */
export function validateGrid(grid: Grid) {
  clearErrors(grid);
  grid.solved = true;

  for (let row = 0; row < grid.size; row++) {
    const line: number[] = new Array();
    const seen: Map<number, number> = new Map();
    let complete = true;
    for (let col = 0; col < grid.size; col++) {
      const cell = grid.cells[row][col];
      if (cell.value.length != 1) {
        complete = false;
        grid.solved = false;
        continue;
      }
      const value = cell.value[0];
      line.push(value);
      const prevCol = seen.get(value);
      if (prevCol === undefined) {
        seen.set(value, col);
        continue;
      }
      cell.error = true;
      grid.cells[row][prevCol].error = true;
      grid.solved = false;
    }
    if (complete) {
      validateClue(grid.clues.left[row], line);
      line.reverse();
      validateClue(grid.clues.right[row], line);
    }
    if (grid.clues.left[row].error || grid.clues.right[row].error) {
      grid.solved = false;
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
        grid.solved = false;
        continue;
      }
      const value = cell.value[0];
      line.push(value);
      const prevRow = seen.get(value);
      if (prevRow === undefined) {
        seen.set(value, row);
        continue;
      }
      cell.error = true;
      grid.cells[prevRow][col].error = true;
      grid.solved = false;
    }
    if (complete) {
      validateClue(grid.clues.top[col], line);
      line.reverse();
      validateClue(grid.clues.bottom[col], line);
    }
    if (grid.clues.top[col].error || grid.clues.bottom[col].error) {
      grid.solved = false;
    }
  }
}

export function checkAgainstSolution(grid: Grid, solution: Cell[][]): boolean {
  let ok = true;
  clearErrors(grid);
  for (let col = 0; col < grid.size; col++) {
    for (let row = 0; row < grid.size; row++) {
      const value = solution[row][col].value[0]!;
      const cell = grid.cells[row][col];
      if (cell.value !== undefined && !cell.value.includes(value)) {
        console.log(`ng ${row} ${col}`);
        cell.error = true;
        ok = false;
      }
    }
  }
  return ok;
}
