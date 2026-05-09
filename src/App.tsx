import { useState } from "react";
import "./App.css";
import React from "react";

/**
 * A cell may be empty, a list of pencil marks, a mutable value, or a fixed
 * value.
 */
type Cell = {
  fixed: boolean;
  value: number[];
  error: boolean;
};

/**
 * A clue is the number of visible skyscrapers from the specified position,
 * which is a row index for horizontal clues, and a column index for vertical
 * clues.
 */
type Clue = {
  count: number | null;
  error: boolean;
};
type Clues = {
  top: Clue[];
  bottom: Clue[];
  left: Clue[];
  right: Clue[];
};

/**
 * The grid contains all the state required for the skyscraper game. Cells are
 * arranged by (row, column), with the (0, 0) referring to the top-left of the
 * grid.
 */
type Grid = {
  size: number;
  clues: Clues;
  cells: Cell[][];
  solved: boolean;
};

/** Configured clue */
type ConfigClue = {
  pos: number;
  count: number;
};
type ConfigClues = {
  top: ConfigClue[];
  bottom: ConfigClue[];
  left: ConfigClue[];
  right: ConfigClue[];
};

/** Configured cell value. */
type ConfigCell = {
  row: number;
  col: number;
  value: number;
};

/** A game configuration. */
type Config = {
  size: number;
  clues: ConfigClues;
  fixedCells: ConfigCell[];
};

/** Creates a square matrix of empty cells. */
function makeEmptyCells(size: number): Cell[][] {
  return Array.from({ length: size }, () =>
    Array.from({ length: size }, () => {
      return {
        fixed: false,
        value: [],
        error: false,
      };
    }),
  );
}

/** Creates the clue array. */
function makeClueArray(size: number, config: ConfigClue[]): Clue[] {
  const clues: Clue[] = Array.from({ length: size }, () => {
    return { count: null, error: false };
  });
  for (const c of config) {
    clues[c.pos].count = c.count;
  }
  return clues;
}

/** Constructs a grid from the provided config. */
function makeGrid(config: Config): Grid {
  const clues = {
    top: makeClueArray(config.size, config.clues.top),
    bottom: makeClueArray(config.size, config.clues.bottom),
    left: makeClueArray(config.size, config.clues.left),
    right: makeClueArray(config.size, config.clues.right),
  };
  const cells = makeEmptyCells(config.size);
  for (const c of config.fixedCells) {
    const cell = cells[c.row][c.col];
    cell.fixed = true;
    cell.value = [c.value];
  }
  return {
    size: config.size,
    clues,
    cells,
    solved: false,
  };
}

/** Validates a clue, or marks it with an error. */
function validateClue(clue: Clue, line: number[], complete: boolean) {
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
  clue.error = (complete && visible != clue.count) || visible > clue.count;
}

/** Validates the grid, marking cells and clues with errors. */
function validateGrid(grid: Grid) {
  // Clear previous error states.
  grid.solved = true;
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
    validateClue(grid.clues.left[row], line, complete);
    line.reverse();
    validateClue(grid.clues.right[row], line, complete);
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
    validateClue(grid.clues.top[col], line, complete);
    line.reverse();
    validateClue(grid.clues.bottom[col], line, complete);
    if (grid.clues.top[col].error || grid.clues.bottom[col].error) {
      grid.solved = false;
    }
  }
}

function App() {
  /*
  const config: Config = {
    size: 6,
    clues: {
      top: [{ pos: 5, count: 4 }],
      bottom: [
        { pos: 2, count: 1 },
        { pos: 3, count: 2 },
      ],
      left: [
        { pos: 0, count: 5 },
        { pos: 1, count: 3 },
      ],
      right: [
        { pos: 1, count: 3 },
        { pos: 2, count: 4 },
        { pos: 3, count: 3 },
      ],
    },
    fixedCells: [
      { row: 2, col: 1, value: 5 },
      { row: 3, col: 2, value: 1 },
    ],
  };
  */
  const config: Config = {
    size: 6,
    clues: {
      top: [
        { pos: 2, count: 3 },
        { pos: 3, count: 3 },
      ],
      bottom: [
        { pos: 0, count: 3 },
        { pos: 2, count: 3 },
        { pos: 3, count: 4 },
      ],
      left: [
        { pos: 0, count: 2 },
        { pos: 2, count: 3 },
      ],
      right: [
        { pos: 2, count: 2 },
        { pos: 4, count: 4 },
        { pos: 5, count: 2 },
      ],
    },
    fixedCells: [
      { row: 1, col: 3, value: 3 },
      { row: 3, col: 4, value: 4 },
    ],
  };
  const [grid, setGrid] = useState(makeGrid(config));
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
      const next: Grid = {
        ...prev,
        cells,
      };
      validateGrid(next);
      setUndoStack([...undoStack, next]);
      setRedoStack([]);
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
    }
  }

  function redo() {
    if (redoStack.length > 0) {
      const last = redoStack[redoStack.length - 1];
      setUndoStack([...undoStack, last]);
      setRedoStack(redoStack.slice(0, redoStack.length - 1));
      validateGrid(last);
      setGrid(last);
    }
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
          {/* Top clues */}
          <div />
          {grid.clues.top.map((n, c) => (
            <div
              key={`top-${c}`}
              className="text-center"
              style={{ color: grid.clues.top[c].error ? "red" : "" }}
            >
              {n.count || ""}
            </div>
          ))}
          <div />

          {/* Rows */}
          {grid.cells.map((row, r) => (
            <React.Fragment key={r}>
              {/* Left clue */}
              <div
                className="text-center"
                style={{ color: grid.clues.left[r].error ? "red" : "" }}
              >
                {grid.clues.left[r].count || ""}
              </div>
              {/* Cells */}
              {row.map((cell, c) => (
                <input
                  style={{
                    textAlign: "center",
                    fontWeight: cell.value.length == 1 ? "bold" : "normal",
                    color: cell.error ? "red" : "",
                  }}
                  key={`${r}-${c}`}
                  type="text"
                  value={cell.value.join("")}
                  disabled={cell.fixed}
                  onChange={(e) => {
                    const values = e.target.value
                      .split("")
                      .map(Number)
                      .filter(
                        (v) => !Number.isNaN(v) && v > 0 && v <= grid.size,
                      );
                    const unique = [...new Set(values)];
                    unique.sort();
                    setCell(r, c, unique);
                  }}
                  className="w-[60px] h-[60px] text-center border text-xl"
                />
              ))}
              {/* Right clue */}
              <div
                className="text-center"
                style={{
                  color: grid.clues.right[r].error ? "red" : "",
                }}
              >
                {grid.clues.right[r].count || ""}
              </div>
            </React.Fragment>
          ))}

          {/* Bottom clues */}
          <div />
          {grid.clues.bottom.map((n, c) => (
            <div
              key={`bottom-${c}`}
              className="text-center"
              style={{
                color: grid.clues.bottom[c].error ? "red" : "",
              }}
            >
              {n.count || ""}
            </div>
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
      </div>
    </>
  );
}

export default App;
