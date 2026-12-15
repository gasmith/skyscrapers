import React, { useState } from "react";
import type { ReactElement, RefObject } from "react";
// oxlint-disable-next-line import/no-unassigned-import
import "./App.css";
import type {
  Cell,
  Clue,
  Config,
  Difficulty,
  Grid,
  Hint,
  Side,
  ValidationResult,
} from "./types.ts";
import { makeSolver, solveIter, solverToCells } from "./solver.ts";
import { validateAgainstSolution, cloneGrid, makeGrid, validateGrid, errorToKey } from "./grid.ts";
import { randomPuzzle } from "./generator.ts";
import { encodeConfig, parseConfig } from "./config.ts";

type onSetCellFunc = (r: number, c: number, values: number[]) => any;

function hintAffectsCell(row: number, col: number, hint: Hint): boolean {
  switch (hint.kind) {
    case "row":
      return hint.rows.includes(row);
    case "col":
      return hint.cols.includes(col);
    case "fish":
      return hint.rows.includes(row) && hint.cols.includes(col);
    case "chain":
      return (
        (hint.start.row === row && hint.start.col === col) ||
        (hint.end.row === row && hint.end.col === col)
      );
  }
}

type CellInputParams = {
  row: number;
  col: number;
  cell: Cell;
  gridSize: number;
  onSetCell: onSetCellFunc;
  valid?: ValidationResult;
  hint?: Hint;
};
function CellInput(params: CellInputParams) {
  const { row, col, cell, gridSize, onSetCell, valid, hint } = params;
  const errorKey = errorToKey({ kind: "cell", row, col });
  const hasError = valid?.errorKeys.has(errorKey) ?? false;
  const hasHint = hint ? hintAffectsCell(row, col, hint) : false;
  return (
    <input
      style={{
        textAlign: "center",
        fontWeight: cell.value.length === 1 ? "bold" : "normal",
        fontSize: cell.value.length === 1 ? "24px" : "inherit",
        color: hasError ? "red" : "",
        width: "60px",
        height: "60px",
        margin: "4px",
        borderStyle: "solid",
        borderWidth: 2,
        borderRadius: 4,
        borderColor: hasHint ? "#ffff00" : "#444444",
      }}
      key={`${row}-${col}`}
      type="text"
      value={cell.value.join("")}
      disabled={cell.fixed}
      onChange={(e) => {
        const rawValues = e.target.value
          .split("")
          .map(Number)
          .filter((v) => !Number.isNaN(v) && v > 0 && v <= gridSize);
        const unique = new Set<number>();
        for (const v of rawValues) {
          if (unique.has(v)) {
            unique.delete(v);
          } else {
            unique.add(v);
          }
        }
        const values = [...unique];
        values.sort((a, b) => a - b);
        onSetCell(row, col, values);
      }}
    />
  );
}

function ClueDiv(params: { clue: Clue; side: Side; index: number; valid?: ValidationResult }) {
  const { clue, side, index, valid } = params;
  const errorKey = errorToKey({ kind: "clue", side, index });
  const hasError = valid?.errorKeys.has(errorKey) ?? false;
  return (
    <div className="text-center" style={{ color: hasError ? "red" : "" }}>
      {clue.count ?? ""}
    </div>
  );
}

function parseDifficulty(params: URLSearchParams): Difficulty {
  const raw = params.get("difficulty");
  if (raw === "easy" || raw === "hard" || raw === "extreme") {
    return raw;
  }
  return "easy";
}

function parseSize(params: URLSearchParams): number {
  const raw = Math.trunc(Number(params.get("size") ?? "5"));
  return Math.min(Math.max(raw, 3), 8);
}

function App(): ReactElement {
  const config: RefObject<Config | undefined> = React.useRef(undefined);
  if (!config.current) {
    const params = new URLSearchParams(globalThis.location.search);
    const configParam = params.get("config");
    if (configParam) {
      config.current = parseConfig(configParam);
    } else {
      const size = parseSize(params);
      const difficulty = parseDifficulty(params);
      config.current = randomPuzzle(size, difficulty);
      params.set("difficulty", difficulty);
    }
    params.set("size", config.current.size.toString());
    params.set("config", encodeConfig(config.current));
    globalThis.history.replaceState(null, "", `?${params.toString()}`);
  }
  const [grid, setGrid] = useState(makeGrid(config.current));
  const [valid, setValid] = useState<ValidationResult | undefined>(undefined);
  const [hint, setHint] = useState<Hint | undefined>(undefined);
  const [undoStack, setUndoStack] = useState<Grid[]>([grid]);
  const [redoStack, setRedoStack] = useState<Grid[]>([]);

  function setCell(r: number, c: number, value: number[]) {
    setGrid((prev) => {
      if (JSON.stringify(prev.cells[r][c].value) === JSON.stringify(value)) {
        return prev;
      }
      const next = cloneGrid(prev);
      next.cells[r][c].value = value;
      setUndoStack([...undoStack, next]);
      setRedoStack([]);
      setValid(validateGrid(next));
      setHint(undefined);
      return next;
    });
  }

  function reset() {
    if (undoStack.length > 1) {
      const [init] = undoStack;
      setUndoStack([...undoStack, init]);
      setRedoStack([]);
      setGrid(init);
      setValid(undefined);
      setHint(undefined);
    }
  }

  function undo() {
    if (undoStack.length > 1) {
      const last = undoStack.at(-1)!;
      const desired = undoStack.at(-2)!;
      setUndoStack(undoStack.slice(0, -1));
      setRedoStack([...redoStack, last]);
      setGrid(desired);
      setValid(validateGrid(desired));
      setHint(undefined);
    }
  }

  function redo() {
    if (redoStack.length > 0) {
      const last = redoStack.at(-1)!;
      setUndoStack([...undoStack, last]);
      setRedoStack(redoStack.slice(0, -1));
      validateGrid(last);
      setGrid(last);
      setValid(validateGrid(last));
      setHint(undefined);
    }
  }

  function check() {
    if (undoStack.length > 1) {
      const [init] = undoStack;
      const solver = makeSolver(init);
      while (true) {
        if (!solveIter(solver)) {
          const solution = solverToCells(solver, init.cells);
          setValid(validateAgainstSolution(grid, solution));
          break;
        }
      }
    }
  }

  function toggleHint() {
    setHint((prev) => {
      if (prev === undefined) {
        const solver = makeSolver(grid);
        return solveIter(solver);
      }
    });
  }

  function stepSolver() {
    setGrid((prev) => {
      if (valid?.solved) {
        return prev;
      }
      const solver = makeSolver(prev);
      if (!solveIter(solver)) {
        return prev;
      }
      const cells = solverToCells(solver, prev.cells);
      const next: Grid = { ...prev, cells };
      setUndoStack([...undoStack, next]);
      setRedoStack([]);
      setValid(validateGrid(next));
      setHint(undefined);
      return next;
    });
  }

  return (
    <>
      <div className="p-6 font-sans">
        <h1 className="text-2xl font-bold mb-4">
          {valid?.solved ? "🎉 " : ""}
          &nbsp; Skyscrapers &nbsp;
          {valid?.solved ? " 🎉" : ""}
        </h1>
        <br />
        <div
          style={{
            display: "grid",
            gridTemplateColumns: `40px repeat(${grid.size}, 72px) 40px`,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div />
          {grid.clues.top.map((clue, c) => (
            <ClueDiv key={`clue-top-${c}`} clue={clue} side="top" index={c} valid={valid} />
          ))}
          <div />

          {grid.cells.map((row, r) => (
            <React.Fragment key={r}>
              <ClueDiv
                key={`clue-left-${r}`}
                clue={grid.clues.left[r]}
                side="left"
                index={r}
                valid={valid}
              />
              {row.map((cell, c) => (
                <CellInput
                  key={`cell-${r}-${c}`}
                  row={r}
                  col={c}
                  cell={cell}
                  gridSize={grid.size}
                  onSetCell={setCell}
                  valid={valid}
                  hint={hint}
                />
              ))}
              <ClueDiv
                key={`clue-right-${r}`}
                clue={grid.clues.right[r]}
                side="right"
                index={r}
                valid={valid}
              />
            </React.Fragment>
          ))}

          <div />
          {grid.clues.bottom.map((clue, c) => (
            <ClueDiv key={`clue-bottom-${c}`} clue={clue} side="bottom" index={c} valid={valid} />
          ))}
          <div />
        </div>
        <br />
        <button onClick={reset} disabled={undoStack.length < 2}>
          Reset
        </button>
        &nbsp;
        <button onClick={undo} disabled={undoStack.length < 2}>
          Undo
        </button>
        &nbsp;
        <button onClick={redo} disabled={redoStack.length === 0}>
          Redo
        </button>
        &nbsp;
        <button onClick={check} disabled={undoStack.length === 0 || valid?.solved}>
          Check
        </button>
        &nbsp;
        <button onClick={toggleHint} disabled={valid?.solved}>
          Hint
        </button>
        &nbsp;
        <button onClick={stepSolver} disabled={valid?.solved}>
          Step Solver
        </button>
      </div>
    </>
  );
}

export default App;
