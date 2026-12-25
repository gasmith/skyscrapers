import { makeGrid } from "./grid";
import permute from "./permute";
import { makeSolver, solveIter, trySolve } from "./solver";
import type { Config, Difficulty, HintKind, Side } from "./types";
import { countVisible } from "./util";

function shuffle(array: unknown[]): void {
  let idx = array.length;
  while (idx !== 0) {
    const swapIdx = Math.floor(Math.random() * idx);
    idx--;
    const swap = array[swapIdx];
    array[swapIdx] = array[idx];
    array[idx] = swap;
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

/** Builds a complete config with every clue and given cell filled in. */
function buildConfig(rows: number[][]): Config {
  const size = rows.length;
  const cols = Array.from({ length: size }, () => Array.from({ length: size }, () => 0));
  for (const [r, row] of rows.entries()) {
    for (const [c, v] of row.entries()) {
      cols[c][r] = v;
    }
  }
  return {
    size,
    clues: {
      top: cols.map((col) => countVisible(col)),
      bottom: cols.map((col) => countVisible(col.toReversed())),
      left: rows.map((row) => countVisible(row)),
      right: rows.map((row) => countVisible(row.toReversed())),
    },
    givens: rows.map((row) => [...row]),
  };
}

function cloneConfig(config: Config): Config {
  return {
    size: config.size,
    clues: {
      top: [...config.clues.top],
      bottom: [...config.clues.bottom],
      left: [...config.clues.left],
      right: [...config.clues.right],
    },
    givens: config.givens.map((row) => [...row]),
  };
}

type ConfigTarget =
  | { kind: "clue"; side: Side; index: number }
  | { kind: "given"; row: number; col: number };

function clueTargets(size: number): ConfigTarget[] {
  const targets: ConfigTarget[] = [];
  for (const side of ["top", "bottom", "left", "right"] as const) {
    for (let index = 0; index < size; ++index) {
      targets.push({ kind: "clue", side, index });
    }
  }
  return targets;
}

function givenTargets(size: number): ConfigTarget[] {
  const targets: ConfigTarget[] = [];
  for (let row = 0; row < size; ++row) {
    for (let col = 0; col < size; ++col) {
      targets.push({ kind: "given", row, col });
    }
  }
  return targets;
}

function removeTarget(config: Config, target: ConfigTarget): void {
  if (target.kind === "clue") {
    config.clues[target.side][target.index] = undefined;
  } else {
    config.givens[target.row][target.col] = undefined;
  }
}

function minimalizeConfig(rows: number[][], hintKinds: Set<HintKind>): Config {
  let config = buildConfig(rows);
  const clues = clueTargets(rows.length);
  const givens = givenTargets(rows.length);
  shuffle(clues);
  shuffle(givens);
  for (const target of [...givens, ...clues]) {
    const candidate = cloneConfig(config);
    removeTarget(candidate, target);
    const solver = makeSolver(makeGrid(candidate));
    if (trySolve(solver, hintKinds)) {
      config = candidate;
    }
  }
  return config;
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
  for (let i = 0; i < 100; ++i) {
    const rows = generateLatinSquare(size);
    const config = minimalizeConfig(rows, hintKinds);
    if (isDifficult(config, difficulty)) {
      return config;
    }
  }
  throw new Error(`failed to generate ${difficulty} puzzle`);
}
