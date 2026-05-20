import permute from "./permute";
import type { Cell, Grid } from "./types";
import { countVisible, popcount } from "./util";

/** A permutation of values, and the visibility counts from each side. */
type PermutationInfo = {
  values: number[];
  visLeft: number;
  visRight: number;
};

function makePermutationInfo(values: number[]): PermutationInfo {
  const visLeft = countVisible(values);
  const visRight = countVisible(values.toReversed());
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
      if (prev != solver.cellMasks[r][c]) {
        /*
        const bits = (solver.cellMasks[r][c] >>> 0).toString(2);
        console.log(`row constrained (${r},${c}): ${bits}`);
        */
        changed = true;
      }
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
      if (prev != solver.cellMasks[r][c]) {
        /*
        const bits = (solver.cellMasks[r][c] >>> 0).toString(2);
        console.log(`col constrained (${r},${c}): ${bits}`);
        */
        changed = true;
      }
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
        let bit = 1 << (row.values[c] - 1);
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

/** Extracts an array of values from a bitmask. */
function extractValues(size: number, mask: number): number[] {
  let values = [];
  for (let bit = 0; bit < size; ++bit) {
    if (mask & (1 << bit)) {
      values.push(bit + 1);
    }
  }
  return values;
}

/** Extracts an array of indexes from a bitmask. */
function extractIndexes(size: number, mask: number): number[] {
  let values = [];
  for (let bit = 0; bit < size; ++bit) {
    if (mask & (1 << bit)) {
      values.push(bit);
    }
  }
  return values;
}

type HallGroupResult =
  | { isValid: boolean; changed: false }
  | { isValid: true; changed: true; subsetMask: number; unionMask: number };

/**
 * Applies Hall's elimination to a generic group of N items.
 */
function processGroup(
  size: number,
  maxK: number,
  getMask: (i: number) => number,
  setMask: (i: number, mask: number) => void,
): HallGroupResult {
  const fullMask = (1 << size) - 1;

  for (let subsetMask = 1; subsetMask <= fullMask; subsetMask++) {
    const k = popcount(subsetMask);
    if (k > maxK) {
      continue;
    }

    let unionMask = 0;
    for (let i = 0; i < size; i++) {
      if ((subsetMask & (1 << i)) !== 0) {
        unionMask |= getMask(i);
      }
    }
    const p = popcount(unionMask);

    if (p < k) {
      return { isValid: false, changed: false };
    }

    if (p === k) {
      let changed = false;
      for (let i = 0; i < size; i++) {
        if ((subsetMask & (1 << i)) === 0) {
          const oldMask = getMask(i);
          const newMask = oldMask & ~unionMask;

          if (newMask === 0) {
            return { isValid: false, changed: false };
          }

          if (newMask !== oldMask) {
            setMask(i, newMask);
            changed = true;
          }
        }
      }
      if (changed) {
        return { isValid: true, changed, subsetMask, unionMask };
      }
    }
  }

  return { isValid: true, changed: false };
}

/**
 * Eliminates "naked subsets" within a row or column.
 */
function eliminateNakedSubsets(solver: Solver): boolean {
  const maxK = solver.size;
  let changed = false;

  for (let r = 0; r < solver.size; r++) {
    const result = processGroup(
      solver.size,
      maxK,
      (c) => solver.cellMasks[r][c],
      (c, mask) => {
        solver.cellMasks[r][c] = mask;
      },
    );
    if (!result.isValid) return false;
    if (result.changed) {
      const cols = extractIndexes(solver.size, result.unionMask);
      console.log(`naked subset on row ${r}, cols ${JSON.stringify(cols)}`);
      changed = true;
    }
  }

  for (let c = 0; c < solver.size; c++) {
    const result = processGroup(
      solver.size,
      maxK,
      (r) => solver.cellMasks[r][c],
      (r, mask) => {
        console.log(`col naked subset: (${r},${c}) -> ${mask}`);
        solver.cellMasks[r][c] = mask;
      },
    );
    if (!result.isValid) return false;
    if (result.changed) {
      const rows = extractIndexes(solver.size, result.unionMask);
      console.log(`naked subset on col ${c}, rows ${JSON.stringify(rows)}`);
      changed = true;
    }
  }

  return changed;
}

/**
 * Eliminates fishes (X-Wings, swordfish).
 */
function eliminateFish(solver: Solver): boolean {
  // X-Wings and swordfish only.
  const maxK = 3;
  let changed = false;
  for (let v = 0; v < solver.size; v++) {
    const valBit = 1 << v;

    // Row-to-Column evaluation for value 'v'
    // For K rows, if 'v' can only go in K columns, eliminate 'v' from those
    // columns in other rows.
    const rowResult = processGroup(
      solver.size,
      maxK,
      // Getter: Return a bitmask of valid COLUMNS for value 'v' in row 'r'
      (r) => {
        let colMask = 0;
        for (let c = 0; c < solver.size; c++) {
          if ((solver.cellMasks[r][c] & valBit) !== 0) colMask |= 1 << c;
        }
        return colMask;
      },
      // Setter: Enforce the new allowed COLUMNS for value 'v' in row 'r'
      (r, newColMask) => {
        for (let c = 0; c < solver.size; c++) {
          if ((newColMask & (1 << c)) === 0) {
            solver.cellMasks[r][c] &= ~valBit; // Remove value 'v' from cell (r, c)
          }
        }
      },
    );
    if (!rowResult.isValid) return false;
    if (rowResult.changed) {
      const rows = extractIndexes(solver.size, rowResult.subsetMask);
      const cols = extractIndexes(solver.size, rowResult.unionMask);
      console.log(`fish for ${v + 1} found on rows ${rows} cols ${cols}`);
      changed = true;
      break;
    }

    // Column-to-Row evaluation for value 'v'
    // For K columns, if 'v' can only go in K rows, eliminate 'v' from those rows in other columns.
    const colResult = processGroup(
      solver.size,
      maxK,
      // Getter: Return a bitmask of valid ROWS for value 'v' in column 'c'
      (c) => {
        let rowMask = 0;
        for (let r = 0; r < solver.size; r++) {
          if ((solver.cellMasks[r][c] & valBit) !== 0) rowMask |= 1 << r;
        }
        return rowMask;
      },
      // Setter: Enforce the new allowed ROWS for value 'v' in column 'c'
      (c, newRowMask) => {
        for (let r = 0; r < solver.size; r++) {
          if ((newRowMask & (1 << r)) === 0) {
            solver.cellMasks[r][c] &= ~valBit; // Remove value 'v' from cell (r, c)
          }
        }
      },
    );
    if (!colResult.isValid) return false;
    if (colResult.changed) {
      const cols = extractIndexes(solver.size, colResult.subsetMask);
      const rows = extractIndexes(solver.size, colResult.unionMask);
      console.log(`fish for ${v + 1} found on rows ${rows} cols ${cols}`);
      changed = true;
      break;
    }
  }

  return changed;
}

/**
 * Looks for chaining paths of two-valued cells, where:
 *
 * - Eliminating the value N on one end of the path forces the value N on the
 *   other end.
 *
 * - Both ends are on the same row/column X.
 *
 * Any other cell along X cannot be value N.
 */
function eliminateByChaining(solver: Solver): boolean {
  function bfs(r: number, c: number, v1: number, v2: number): boolean {
    // We treat v1 as the value that was "ruled out", and v2 as the value that
    // was forced for the first cell.
    const ruledOut = v1;
    const forced = Array.from({ length: solver.size }, () =>
      Array.from({ length: solver.size }, () => 0),
    );
    forced[r][c] = v2;
    console.log(`starting bfs from (${r}, ${c}) ruling out ${v1}`);
    const bfsQueue: number[][] = [[r, c]];
    while (bfsQueue.length > 0) {
      const [rr, cc] = bfsQueue.shift()!;
      const vv = forced[rr][cc];
      console.log(`visit (${rr}, ${cc}) force ${vv}`);

      // Iterate over adjacent cells.
      const neighbors = [];
      for (let rn = 0; rn < solver.size; ++rn) {
        neighbors.push([rn, cc]);
      }
      for (let cn = 0; cn < solver.size; ++cn) {
        neighbors.push([rr, cn]);
      }
      for (const [rn, cn] of neighbors) {
        // Skip if we've already visited.
        if (forced[rn][cn] != 0) {
          continue;
        }
        const cellMask = solver.cellMasks[rn][cn];
        const values = extractValues(solver.size, cellMask);
        // Skip if this neighbor doesn't have this value.
        const idx = values.indexOf(vv);
        if (idx < 0) {
          continue;
        }
        // If there's exactly one other possible option, it is forced.
        if (values.length === 2) {
          bfsQueue.push([rn, cn]);
          forced[rn][cn] = idx === 0 ? values[1] : values[0];
        }
        // If we've just forced ruledOut for (rr, cc), and (rn, cn) is on the
        // same row or column as the original cell, then (rn, cn) cannot have
        // ruledOut.
        if (ruledOut === vv && (r === rr || c === cn)) {
          console.log(`bfs ended at (${rn},${cn})`);
          solver.cellMasks[rn][cn] = cellMask & ~(1 << (vv - 1));
          return true;
        }
      }
    }
    console.log(`bfs ended without finding a match`);
    return false;
  }

  for (let r = 0; r < solver.size; ++r) {
    for (let c = 0; c < solver.size; ++c) {
      // Figure out whether there are exactly two values here.
      const bits = extractValues(solver.size, solver.cellMasks[r][c]);
      if (bits.length !== 2) {
        continue;
      }
      if (bfs(r, c, bits[0], bits[1])) {
        return true;
      }
      if (bfs(r, c, bits[1], bits[0])) {
        return true;
      }
    }
  }

  return false;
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
  // Try simple CSP first.
  const a = propagateRowsToCells(solver);
  const b = propagateCellsToCols(solver);
  const c = propagateColsToCells(solver);
  const d = propagateCellsToRows(solver);
  if (a || b || c || d) {
    return true;
  }

  if (eliminateNakedSubsets(solver)) {
    return true;
  }

  if (eliminateFish(solver)) {
    return true;
  }

  return eliminateByChaining(solver);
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
    const value = extractValues(solver.size, mask);
    return { ...cell, value };
  }

  function maybeUpdateCell(cell: Cell, mask: number): Cell {
    return matchesMask(cell, mask) ? cell : updateCell(cell, mask);
  }

  return cells.map((row, r) =>
    row.map((cell, c) => maybeUpdateCell(cell, solver.cellMasks[r][c])),
  );
}
