import { makeGrid } from "./grid";
import permute from "./permute";
import { makeSolver, solveIter, trySolve } from "./solver";
import type { Config, Constraint, Difficulty, HintKind } from "./types";
import { countVisible } from "./util";

function shuffle(array: unknown[]) {
  let idx = array.length;
  while (idx !== 0) {
    const swapIdx = Math.floor(Math.random() * idx);
    idx--;
    [array[idx], array[swapIdx]] = [array[swapIdx], array[idx]];
  }
}

function isRowCompatible(cells: number[][], row: number[]): boolean {
  for (let c = 0; c < row.length; ++c) {
    // oxlint-disable-next-line typescript/prefer-for-of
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
  const constraints: Constraint[] = [];
  const cols = Array.from({ length: rows.length }, () =>
    Array.from({ length: rows.length }, () => 0),
  );
  for (const [r, row] of rows.entries()) {
    for (const [c, v] of row.entries()) {
      cols[c][r] = v;
    }
    constraints.push(
      {
        kind: "edge",
        side: "left",
        index: r,
        value: countVisible(row),
      },
      {
        kind: "edge",
        side: "right",
        index: r,
        value: countVisible(row.toReversed()),
      },
    );
  }
  for (const [c, col] of cols.entries()) {
    constraints.push(
      {
        kind: "edge",
        side: "top",
        index: c,
        value: countVisible(col),
      },
      {
        kind: "edge",
        side: "bottom",
        index: c,
        value: countVisible(col.toReversed()),
      },
    );
  }
  return constraints;
}

function buildCellConstraints(rows: number[][]): Constraint[] {
  const constraints: Constraint[] = [];
  for (const [r, row] of rows.entries()) {
    for (const [c, v] of row.entries()) {
      constraints.push({ kind: "cell", row: r, col: c, value: v });
    }
  }
  return constraints;
}

function minimalizeConstraints(rows: number[][], hintKinds: Set<HintKind>): Constraint[] {
  const edgeConstraints = buildEdgeConstraints(rows);
  const cellConstraints = buildCellConstraints(rows);
  shuffle(edgeConstraints);
  shuffle(cellConstraints);
  const optional = [...edgeConstraints, ...cellConstraints];
  const required: Constraint[] = [];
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
  const hintKinds = new Set<HintKind>(["row", "col"]);
  switch (difficulty) {
    case "easy":
      break;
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
  for (let i = 0; i < 50; ++i) {
    const rows = generateLatinSquare(size);
    const constraints = minimalizeConstraints(rows, hintKinds);
    const config = { size, constraints };
    if (isDifficult(config, difficulty)) {
      return config;
    }
  }
  throw new Error(`failed to generate ${difficulty} puzzle`);
}
