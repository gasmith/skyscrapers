import { makeGrid } from "./grid";
import permute from "./permute";
import { makeSolver, solveIter, solverToCells, trySolve } from "./solver";
import type { Config, Constraint, Difficulty, Grid, HintKind } from "./types";
import { countVisible } from "./util";

function shuffle<T>(array: T[]) {
  let idx = array.length;
  while (idx != 0) {
    let swapIdx = Math.floor(Math.random() * idx);
    idx--;
    [array[idx], array[swapIdx]] = [array[swapIdx], array[idx]];
  }
}

function isRowCompatible(cells: number[][], row: number[]): boolean {
  for (let c = 0; c < row.length; ++c) {
    for (let r = 0; r < cells.length; ++r) {
      if (row[c] === cells[r][c]) {
        return false;
      }
    }
  }
  return true;
}

function generateLatinSquare(size: number): number[][] {
  const values = Array.from({ length: size }, (_, i) => i + 1);
  const rows = permute(values);
  shuffle(rows);

  const cells: number[][] = [];
  while (cells.length < size) {
    const row = rows.pop()!;
    if (isRowCompatible(cells, row)) {
      cells.push(row);
    }
  }

  return cells;
}

function buildEdgeConstraints(rows: number[][]): Constraint[] {
  const constraints: Constraint[] = new Array();
  const cols = Array.from({ length: rows.length }, () =>
    Array.from({ length: rows.length }, () => 0),
  );
  for (const [r, row] of rows.entries()) {
    for (const [c, v] of row.entries()) {
      cols[c][r] = v;
    }
    constraints.push({
      kind: "edge",
      side: "left",
      index: r,
      value: countVisible(row),
    });
    constraints.push({
      kind: "edge",
      side: "right",
      index: r,
      value: countVisible(row.toReversed()),
    });
  }
  for (const [c, col] of cols.entries()) {
    constraints.push({
      kind: "edge",
      side: "top",
      index: c,
      value: countVisible(col),
    });
    constraints.push({
      kind: "edge",
      side: "bottom",
      index: c,
      value: countVisible(col.toReversed()),
    });
  }
  return constraints;
}

type Puzzle = {
  rows: number[][];
  constraints: Constraint[];
};

function validateUnique(
  grid: Grid,
  rows: number[][],
  hintKinds: Set<HintKind>,
): boolean {
  const solver = makeSolver(grid);
  if (!trySolve(solver, hintKinds)) {
    return false;
  }
  const cells = solverToCells(solver, grid.cells);
  for (let r = 0; r < grid.size; ++r) {
    for (let c = 0; c < grid.size; ++c) {
      const cell = cells[r][c];
      if (cell.value.length !== 1 || cell.value[0] !== rows[r][c]) {
        return false;
      }
    }
  }
  return true;
}

function generateUnique(size: number, hintKinds: Set<HintKind>): Puzzle {
  while (true) {
    const rows = generateLatinSquare(size);
    const constraints = buildEdgeConstraints(rows);
    const grid = makeGrid({ size, constraints });
    if (validateUnique(grid, rows, hintKinds)) {
      return { rows, constraints };
    }
  }
}

function minimalize(
  rows: number[][],
  constraints: Constraint[],
  hintKinds: Set<HintKind>,
): Constraint[] {
  const optional = Array.from(constraints);
  const required: Constraint[] = [];
  shuffle(optional);
  while (optional.length > 0) {
    const candidate = optional.pop()!;
    const subset = [...optional, ...required];
    const grid = makeGrid({
      size: rows.length,
      constraints: subset,
    });
    const solver = makeSolver(grid);
    if (!trySolve(solver, hintKinds)) {
      required.push(candidate);
    }
  }
  return required;
}

function isDifficult(config: Config, difficulty: Difficulty): boolean {
  if (difficulty === "easy") {
    return true;
  }
  const grid = makeGrid(config);
  const solver = makeSolver(grid);
  while (true) {
    const hint = solveIter(solver);
    if (hint === undefined) {
      break;
    }
    console.log(hint);
    if (hint.kind === "chain") {
      return true;
    }
    if (hint.kind === "fish" && difficulty === "hard") {
      return true;
    }
  }
  return false;
}

function getHintKinds(difficulty: Difficulty): Set<HintKind> {
  const hintKinds: Set<HintKind> = new Set(["row", "col"]);
  switch (difficulty) {
    case "hard":
      hintKinds.add("fish");
      break;
    case "extreme":
      hintKinds.add("fish");
      hintKinds.add("chain");
      break;
  }
  return hintKinds;
}

export function randomPuzzle(size: number, difficulty: Difficulty): Config {
  const hintKinds = getHintKinds(difficulty);
  for (let i = 0; i < 20; ++i) {
    console.log("generating random puzzle");
    const { rows, constraints } = generateUnique(size, hintKinds);
    const minimal = minimalize(rows, constraints, hintKinds);
    const config = { size, constraints: minimal };
    if (isDifficult(config, difficulty)) {
      return config;
    }
  }
  throw Error(`failed to generate ${difficulty} puzzle`);
}
