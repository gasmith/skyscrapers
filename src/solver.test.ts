import { describe, expect, test } from "vitest";
import { parseConfig } from "./config";
import { makeGrid } from "./grid";
import { makeSolver, solveIter, solverToCells, trySolve } from "./solver";
import type { Cell, Grid, Hint, HintKind } from "./types";

const BASIC_HINTS = new Set<HintKind>(["row", "col"]);
const FISH_HINTS = new Set<HintKind>(["row", "col", "fish"]);
const ALL_HINTS = new Set<HintKind>(["row", "col", "fish", "chain"]);

function gridFrom(config: string): Grid {
  return makeGrid(parseConfig(config));
}

function collectHints(grid: Grid, hintKinds: Set<HintKind>): Hint[] {
  const solver = makeSolver(grid);
  const hints: Hint[] = [];
  while (true) {
    const hint = solveIter(solver, hintKinds);
    if (hint === undefined) {
      return hints;
    }
    hints.push(hint);
  }
}

function solvedValues(grid: Grid, hintKinds: Set<HintKind>): number[][] | undefined {
  const solver = makeSolver(grid);
  if (!trySolve(solver, hintKinds)) {
    return undefined;
  }
  return solverToCells(solver, grid.cells).map((row) => row.map((cell) => cell.value[0]));
}

function canSolve(config: string, hintKinds: Set<HintKind>): boolean {
  return trySolve(makeSolver(gridFrom(config)), hintKinds);
}

describe("solver", () => {
  test("solves a puzzle using only row and column propagation", () => {
    const grid = gridFrom("s4-t3-b1-r1..3-c001-c111");
    expect(solvedValues(grid, BASIC_HINTS)).toStrictEqual([
      [1, 3, 2, 4],
      [3, 1, 4, 2],
      [2, 4, 1, 3],
      [4, 2, 3, 1],
    ]);
  });

  test("reports row and column hints for each propagation step", () => {
    const hints = collectHints(gridFrom("s4-t4.1-r.2"), BASIC_HINTS);
    expect(hints).toStrictEqual([
      { kind: "row", rows: [1] },
      { kind: "col", cols: [0, 2] },
      { kind: "row", rows: [0, 1, 2, 3] },
      { kind: "col", cols: [3, 1, 2] },
      { kind: "row", rows: [0, 2, 3] },
    ]);
  });

  test("solves a puzzle that requires a fish hint", () => {
    const config = "s5-t3..22-l.2.22-r....3-c222";
    expect(canSolve(config, BASIC_HINTS)).toBe(false);

    const hints = collectHints(gridFrom(config), FISH_HINTS);
    expect(hints.find((hint) => hint.kind === "fish")).toStrictEqual({
      kind: "fish",
      rows: [0, 4],
      cols: [1, 2],
      value: 5,
      eliminations: [
        { row: 1, col: 1 },
        { row: 1, col: 2 },
        { row: 3, col: 1 },
        { row: 3, col: 2 },
      ],
    });
    expect(solvedValues(gridFrom(config), FISH_HINTS)).toStrictEqual([
      [1, 3, 5, 4, 2],
      [4, 1, 3, 2, 5],
      [5, 4, 2, 3, 1],
      [3, 2, 1, 5, 4],
      [2, 5, 4, 1, 3],
    ]);
  });

  test("solves a puzzle that requires a chain hint", () => {
    const config = "s5-t33-b.3..4-l4..3-r1..3";
    expect(canSolve(config, BASIC_HINTS)).toBe(false);
    expect(canSolve(config, FISH_HINTS)).toBe(false);

    const fishHints = collectHints(gridFrom(config), FISH_HINTS);
    expect(fishHints.some((hint) => hint.kind === "chain")).toBe(false);

    const hints = collectHints(gridFrom(config), ALL_HINTS);
    expect(hints.find((hint) => hint.kind === "chain")).toStrictEqual({
      kind: "chain",
      start: { row: 1, col: 0 },
      end: { row: 0, col: 0 },
      value: 1,
    });
    expect(solvedValues(gridFrom(config), ALL_HINTS)).toStrictEqual([
      [2, 1, 3, 4, 5],
      [4, 2, 1, 5, 3],
      [3, 5, 2, 1, 4],
      [1, 4, 5, 3, 2],
      [5, 3, 4, 2, 1],
    ]);
  });

  test("makes no progress on an unconstrained grid", () => {
    expect(collectHints(gridFrom("s3"), ALL_HINTS)).toStrictEqual([]);
    expect(canSolve("s3", ALL_HINTS)).toBe(false);
  });

  test("converts cell masks to values and preserves unchanged cells", () => {
    const cells: Cell[][] = [
      [
        { fixed: false, value: [] },
        { fixed: false, value: [] },
        { fixed: false, value: [2] },
      ],
      [
        { fixed: false, value: [1, 2] },
        { fixed: false, value: [] },
        { fixed: false, value: [1, 3] },
      ],
    ];
    const result = solverToCells(
      {
        size: 3,
        cellMasks: [
          [0b111, 0b101, 0b010],
          [0b011, 0b001, 0b111],
        ],
      },
      cells,
    );

    expect(result).toStrictEqual([
      [
        { fixed: false, value: [] },
        { fixed: false, value: [1, 3] },
        { fixed: false, value: [2] },
      ],
      [
        { fixed: false, value: [1, 2] },
        { fixed: false, value: [1] },
        { fixed: false, value: [1, 2, 3] },
      ],
    ]);
    expect(result[0][0]).toBe(cells[0][0]);
    expect(result[0][2]).toBe(cells[0][2]);
    expect(result[1][0]).toBe(cells[1][0]);
  });
});
