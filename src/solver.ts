import permute from "./permute";
import type { Cell, Grid } from "./types";

/** A permutation of values, and the visibility counts from each side. */
type PermutationInfo = {
  values: number[];
  visLeft: number;
  visRight: number;
};

function countVisible(values: number[]): number {
  let max = 0;
  let visible = 0;
  for (const value of values) {
    if (value > max) {
      visible++;
      max = value;
    }
  }
  return visible;
}

function makePermutationInfo(values: number[]): PermutationInfo {
  const visLeft = countVisible(values);
  const reversed = [...values].reverse();
  const visRight = countVisible(reversed);
  return {
    values,
    visLeft,
    visRight,
  };
}

/** Lazily-initialized cache of permutation data. */
const cachedPermutationData: Map<number, PermutationInfo[]> = new Map();

/** Returns `PermutationInfo` for all permutations of 1..=n. */
function getPermutations(n: number): PermutationInfo[] {
  const cached = cachedPermutationData.get(n);
  if (cached !== undefined) {
    return cached;
  }
  const values = Array.from({ length: n }, (_, i) => i + 1);
  const data = permute(values).map((v) => makePermutationInfo(v));
  cachedPermutationData.set(n, data);
  return data;
}

type Solver = {
  size: number;
  rows: PermutationInfo[][];
  cols: PermutationInfo[][];
  cellMasks: number[][];
};

export function makeSolver(grid: Grid): Solver {
  const data = getPermutations(grid.size);
  // Fill cell masks. Empty cell means any value is allowed.
  const cellMasks = Array.from({ length: grid.size }, () =>
    Array.from({ length: grid.size }, () => 0),
  );
  for (let r = 0; r < grid.size; ++r) {
    for (let c = 0; c < grid.size; ++c) {
      const cell = grid.cells[r][c];
      if (cell.value.length == 0) {
        cellMasks[r][c] = (1 << grid.size) - 1;
      } else {
        for (const value of grid.cells[r][c].value) {
          cellMasks[r][c] |= 1 << (value - 1);
        }
      }
    }
  }
  // Filter row permutations by visibility clues and cell masks.
  const rows = new Array();
  for (let r = 0; r < grid.size; ++r) {
    const row = data.filter((p) => {
      const visLeft = grid.clues.left[r].count;
      if (visLeft && visLeft != p.visLeft) {
        return false;
      }
      const visRight = grid.clues.right[r].count;
      if (visRight && visRight != p.visRight) {
        return false;
      }
      for (let c = 0; c < grid.size; ++c) {
        const bit = 1 << (p.values[c] - 1);
        if ((bit & cellMasks[r][c]) == 0) {
          return false;
        }
      }
      return true;
    });

    rows.push(row);
  }
  // Filter col permutations by visibility clues and cell masks.
  const cols = new Array();
  for (let c = 0; c < grid.size; ++c) {
    const col = data.filter((p) => {
      const visTop = grid.clues.top[c].count;
      if (visTop && visTop != p.visLeft) {
        return false;
      }
      const visBottom = grid.clues.bottom[c].count;
      if (visBottom && visBottom != p.visRight) {
        return false;
      }
      for (let r = 0; r < grid.size; ++r) {
        const bit = 1 << (p.values[r] - 1);
        if ((bit & cellMasks[r][c]) == 0) {
          return false;
        }
      }
      return true;
    });

    cols.push(col);
  }
  return { size: grid.size, rows, cols, cellMasks };
}

function propagateRowsToCells(solver: Solver): boolean {
  let changed = false;
  for (let r = 0; r < solver.size; ++r) {
    for (let c = 0; c < solver.size; ++c) {
      let mask = 0;
      for (const row of solver.rows[r]) {
        const value = row.values[c];
        mask |= 1 << (value - 1);
      }
      const prev = solver.cellMasks[r][c];
      solver.cellMasks[r][c] &= mask;
      changed ||= prev != solver.cellMasks[r][c];
    }
  }
  return changed;
}

function propagateColsToCells(solver: Solver): boolean {
  let changed = false;
  for (let r = 0; r < solver.size; ++r) {
    for (let c = 0; c < solver.size; ++c) {
      let mask = 0;
      for (const col of solver.cols[c]) {
        const value = col.values[r];
        mask |= 1 << (value - 1);
      }
      const prev = solver.cellMasks[r][c];
      solver.cellMasks[r][c] &= mask;
      changed ||= prev != solver.cellMasks[r][c];
    }
  }
  return changed;
}

function propagateCellsToCols(solver: Solver): boolean {
  let changed = false;
  for (let c = 0; c < solver.size; ++c) {
    const cols = solver.cols[c];
    let ci = 0;
    while (ci < cols.length) {
      const col = cols[ci];
      let keep = true;
      for (let r = 0; r < solver.size; ++r) {
        let mask = solver.cellMasks[r][c];
        let bit = 1 << (col.values[r] - 1);
        if ((bit & mask) === 0) {
          keep = false;
          break;
        }
      }
      if (keep) {
        ci++;
      } else {
        cols.splice(ci, 1);
        changed = true;
      }
    }
  }
  return changed;
}

function propagateCellsToRows(solver: Solver): boolean {
  let changed = false;
  for (let r = 0; r < solver.size; ++r) {
    const rows = solver.rows[r];
    let ri = 0;
    while (ri < rows.length) {
      const row = rows[ri];
      let keep = true;
      for (let c = 0; c < solver.size; ++c) {
        let mask = solver.cellMasks[r][c];
        let bit = 1 << (row.values[r] - 1);
        if ((bit & mask) === 0) {
          keep = false;
          break;
        }
      }
      if (keep) {
        ri++;
      } else {
        rows.splice(ri, 1);
        changed = true;
      }
    }
  }
  return changed;
}

export function isSolved(solver: Solver): boolean {
  for (let r = 0; r < solver.size; ++r) {
    for (let c = 0; c < solver.size; ++c) {
      const mask = solver.cellMasks[r][c];
      if ((mask & (mask - 1)) != 0) {
        return false;
      }
    }
  }
  return true;
}

/** One iteration of constraint propagation, returns true if progress made. */
export function solveIter(solver: Solver): boolean {
  const a = propagateRowsToCells(solver);
  const b = propagateCellsToCols(solver);
  const c = propagateColsToCells(solver);
  const d = propagateCellsToRows(solver);
  return a || b || c || d;
}

/** Attempts to solve with constraint propagation, returns true if fully solved. */
export function trySolve(solver: Solver): boolean {
  while (true) {
    if (!solveIter(solver)) {
      break;
    }
  }
  return isSolved(solver);
}

/** Propagates solver cell state to the grid as pencil marks. */
export function solverToCells(solver: Solver, cells: Cell[][]): Cell[][] {
  const fullMask = (1 << solver.size) - 1;

  function matchesMask(cell: Cell, mask: number): boolean {
    if (cell.value.length === 0) {
      return mask === fullMask;
    }
    let cellMask = 0;
    for (const value of cell.value) {
      cellMask |= 1 << (value - 1);
    }
    return mask === cellMask;
  }

  function updateCell(cell: Cell, mask: number): Cell {
    const value = new Array();
    for (let bit = 0; bit < solver.size; ++bit) {
      if (mask & (1 << bit)) {
        value.push(bit + 1);
      }
    }
    return { ...cell, value };
  }

  function maybeUpdateCell(cell: Cell, mask: number): Cell {
    return matchesMask(cell, mask) ? cell : updateCell(cell, mask);
  }

  return cells.map((row, r) =>
    row.map((cell, c) => maybeUpdateCell(cell, solver.cellMasks[r][c])),
  );
}
