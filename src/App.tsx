import { useState, type RefObject } from "react";
import "./App.css";
import React from "react";
import type { Cell, Clue, Config, Grid, Hint } from "./types.ts";
import { makeSolver, solveIter, solverToCells } from "./solver.ts";
import { makeGrid, validateGrid } from "./grid.ts";
import { randomPuzzle } from "./generator.ts";

type onSetCellFunc = (r: number, c: number, values: number[]) => any;

type CellInputParams = {
  row: number;
  col: number;
  cell: Cell;
  gridSize: number;
  onSetCell: onSetCellFunc;
};
function CellInput(params: CellInputParams) {
  const { row, col, cell, gridSize, onSetCell } = params;
  return (
    <input
      style={{
        textAlign: "center",
        fontWeight: cell.value.length == 1 ? "bold" : "normal",
        color: cell.error ? "red" : "",
      }}
      key={`${row}-${col}`}
      type="text"
      value={cell.value.join("")}
      disabled={cell.fixed}
      onChange={(e) => {
        const values = e.target.value
          .split("")
          .map(Number)
          .filter((v) => !Number.isNaN(v) && v > 0 && v <= gridSize);
        const unique = [...new Set(values)];
        unique.sort();
        onSetCell(row, col, unique);
      }}
      className="w-[60px] h-[60px] text-center border text-xl"
    />
  );
}

function ClueDiv({ clue }: { clue: Clue }) {
  return (
    <div className="text-center" style={{ color: clue.error ? "red" : "" }}>
      {clue.count || ""}
    </div>
  );
}

function App() {
  const config: RefObject<Config | null> = React.useRef({
    size: 6,
    constraints: [
      { kind: "edge", side: "top", index: 1, value: 3 },
      { kind: "edge", side: "top", index: 3, value: 2 },
      { kind: "edge", side: "bottom", index: 1, value: 1 },
      { kind: "edge", side: "bottom", index: 4, value: 4 },
      { kind: "edge", side: "left", index: 1, value: 4 },
      { kind: "edge", side: "left", index: 2, value: 2 },
      { kind: "edge", side: "right", index: 0, value: 1 },
      { kind: "edge", side: "right", index: 2, value: 3 },
      { kind: "edge", side: "right", index: 3, value: 3 },
      { kind: "edge", side: "right", index: 4, value: 3 },
      { kind: "edge", side: "right", index: 5, value: 3 },
      { kind: "cell", row: 4, col: 4, value: 2 },
      { kind: "cell", row: 5, col: 2, value: 3 },
    ],
  });
  /*
  const config: RefObject<Config | null> = React.useRef(null);
  */
  if (config.current === null) {
    config.current = randomPuzzle(6);
  }
  const [grid, setGrid] = useState(makeGrid(config.current));
  const [hint, setHint] = useState<Hint | undefined>(undefined);
  const [undoStack, setUndoStack] = useState<Grid[]>([grid]);
  const [redoStack, setRedoStack] = useState<Grid[]>([]);

  function setCell(r: number, c: number, value: number[]) {
    setGrid((prev) => {
      if (JSON.stringify(prev.cells[r][c].value) === JSON.stringify(value)) {
        return prev;
      }
      const cells = prev.cells.map((row, rr) =>
        row.map((cell, cc) =>
          rr === r && cc === c ? { ...cell, value } : cell,
        ),
      );
      const next: Grid = { ...prev, cells };
      validateGrid(next);
      setUndoStack([...undoStack, next]);
      setRedoStack([]);
      setHint(undefined);
      return next;
    });
  }

  function reset() {
    if (undoStack.length > 1) {
      const init = undoStack[0];
      setUndoStack([init]);
      setRedoStack([]);
      validateGrid(init);
      setGrid(init);
      setHint(undefined);
    }
  }

  function undo() {
    if (undoStack.length > 1) {
      const last = undoStack[undoStack.length - 1];
      const desired = undoStack[undoStack.length - 2];
      setUndoStack(undoStack.slice(0, undoStack.length - 1));
      setRedoStack([...redoStack, last]);
      validateGrid(desired);
      setGrid(desired);
      setHint(undefined);
    }
  }

  function redo() {
    if (redoStack.length > 0) {
      const last = redoStack[redoStack.length - 1];
      setUndoStack([...undoStack, last]);
      setRedoStack(redoStack.slice(0, redoStack.length - 1));
      validateGrid(last);
      setGrid(last);
      setHint(undefined);
    }
  }

  function getHint() {
    const solver = makeSolver(grid);
    setHint(solveIter(solver));
  }

  function stepSolver() {
    setGrid((prev) => {
      if (prev.solved) {
        return prev;
      }
      const solver = makeSolver(prev);
      const hint = solveIter(solver);
      setHint(hint);
      if (!hint) {
        return prev;
      }
      const cells = solverToCells(solver, prev.cells);
      const next: Grid = { ...prev, cells };
      validateGrid(next);
      setUndoStack([...undoStack, next]);
      setRedoStack([]);
      return next;
    });
  }

  return (
    <>
      <div className="p-6 font-sans">
        <h1 className="text-2xl font-bold mb-4">
          {grid.solved ? "🎉 " : ""}
          &nbsp; Skyscrapers &nbsp;
          {grid.solved ? " 🎉" : ""}
        </h1>
        <br />
        <div
          style={{
            display: "grid",
            gridTemplateColumns: `40px repeat(${grid.size}, 60px) 40px`,
            gap: "4px",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div />
          {grid.clues.top.map((clue, c) => (
            <ClueDiv key={`clue-top-${c}`} clue={clue} />
          ))}
          <div />

          {grid.cells.map((row, r) => (
            <React.Fragment key={r}>
              <ClueDiv key={`clue-left-${r}`} clue={grid.clues.left[r]} />
              {row.map((cell, c) => (
                <CellInput
                  key={`cell-${r}-${c}`}
                  row={r}
                  col={c}
                  cell={cell}
                  gridSize={grid.size}
                  onSetCell={setCell}
                />
              ))}
              <ClueDiv key={`clue-right-${r}`} clue={grid.clues.right[r]} />
            </React.Fragment>
          ))}

          <div />
          {grid.clues.bottom.map((clue, c) => (
            <ClueDiv key={`clue-bottom-${c}`} clue={clue} />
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
        <button onClick={redo} disabled={redoStack.length < 1}>
          Redo
        </button>
        &nbsp;
        <button onClick={getHint} disabled={grid.solved}>
          Get Hint
        </button>
        &nbsp;
        <button onClick={stepSolver} disabled={grid.solved}>
          Step Solver
        </button>
        <br />
        <br />
        <div className="font-mono">{hint ? JSON.stringify(hint) : ""}</div>
      </div>
    </>
  );
}

export default App;
