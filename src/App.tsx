import React, { useState } from "react";
import type { CSSProperties, ReactElement, RefObject } from "react";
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
import {
  clearGameState,
  loadGameState,
  loadThemePreference,
  saveGameState,
  saveThemePreference,
} from "./storage.ts";
import type { ThemePreference } from "./storage.ts";

type onSetCellFunc = (r: number, c: number, values: number[]) => any;

function hintAffectsCell(row: number, col: number, hint: Hint): boolean {
  switch (hint.kind) {
    case "row":
      return hint.rows.includes(row);
    case "col":
      return hint.cols.includes(col);
    case "fish":
      return hint.eliminations.some((pos) => pos.row === row && pos.col === col);
    case "chain":
      return hint.end.row === row && hint.end.col === col;
  }
}

type CellInputParams = {
  row: number;
  col: number;
  cell: Cell;
  gridSize: number;
  onSetCell: onSetCellFunc;
  onSelect: (row: number, col: number) => void;
  mobile: boolean;
  active: boolean;
  valid?: ValidationResult;
  hint?: Hint;
};
function CellInput(params: CellInputParams) {
  const { row, col, cell, gridSize, onSetCell, onSelect, mobile, active, valid, hint } = params;
  const errorKey = errorToKey({ kind: "cell", row, col });
  const hasError = valid?.errorKeys.has(errorKey) ?? false;
  const hasHint = hint ? hintAffectsCell(row, col, hint) : false;
  const classes = ["cell"];
  const isValue = cell.value.length === 1;
  if (cell.fixed) {
    classes.push("cell--fixed");
  }
  if (isValue) {
    classes.push("cell--value");
  }
  if (hasError) {
    classes.push("cell--error");
  }
  if (hasHint) {
    classes.push("cell--hint");
  }
  if (active) {
    classes.push("cell--active");
  }
  function applyDigits(raw: string) {
    let next = [...cell.value];
    let changed = false;
    for (const char of raw) {
      const value = Number(char);
      if (!Number.isInteger(value) || value <= 0 || value > gridSize) {
        continue;
      }
      changed = true;
      if (next.includes(value)) {
        next = next.filter((v) => v !== value);
      } else {
        next.push(value);
      }
    }
    if (changed) {
      next.sort((a, b) => a - b);
      onSetCell(row, col, next);
    }
  }
  return (
    <div className={classes.join(" ")}>
      {isValue ? (
        <span className="cell__value" aria-hidden="true">
          {cell.value[0]}
        </span>
      ) : (
        <span className="cell__marks" aria-hidden="true">
          {cell.value.map((mark) => (
            <span className="cell__mark" key={mark}>
              {mark}
            </span>
          ))}
        </span>
      )}
      {mobile ? (
        <button
          type="button"
          className="cell__select"
          aria-label={`Select row ${row + 1}, column ${col + 1}`}
          disabled={cell.fixed}
          onClick={() => onSelect(row, col)}
        />
      ) : (
        <input
          className="cell__input"
          key={`${row}-${col}`}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          disabled={cell.fixed}
          onFocus={(e) => {
            onSelect(row, col);
            e.currentTarget.value = "";
          }}
          onChange={(e) => {
            const input = e.currentTarget;
            const raw = input.value;
            input.value = "";
            applyDigits(raw);
          }}
          onKeyDown={(e) => {
            if (e.metaKey || e.ctrlKey || e.altKey) {
              return;
            }
            if (/^[0-9]$/.test(e.key)) {
              e.preventDefault();
              applyDigits(e.key);
              return;
            }
            if (e.key === "Backspace" || e.key === "Delete") {
              e.preventDefault();
              onSetCell(row, col, []);
            }
          }}
        />
      )}
    </div>
  );
}

function ClueDiv(params: { clue: Clue; side: Side; index: number; valid?: ValidationResult }) {
  const { clue, side, index, valid } = params;
  const errorKey = errorToKey({ kind: "clue", side, index });
  const hasError = valid?.errorKeys.has(errorKey) ?? false;
  const classes = ["clue", `clue--${side}`];
  if (hasError) {
    classes.push("clue--error");
  }
  return <div className={classes.join(" ")}>{clue.count ?? ""}</div>;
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

const GAME_SIZES = [3, 4, 5, 6, 7, 8];
const MIN_HARD_SIZE = 5;
const DIFFICULTIES: Array<{ value: Difficulty; label: string }> = [
  { value: "easy", label: "Easy" },
  { value: "hard", label: "Hard" },
  { value: "extreme", label: "Extreme" },
];

function isDifficultyAvailable(size: number, difficulty: Difficulty): boolean {
  return difficulty === "easy" || size >= MIN_HARD_SIZE;
}

function clampDifficulty(size: number, difficulty: Difficulty): Difficulty {
  return isDifficultyAvailable(size, difficulty) ? difficulty : "easy";
}
const MOBILE_QUERY = "(pointer: coarse)";
const DARK_QUERY = "(prefers-color-scheme: dark)";

function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(
    () => globalThis.matchMedia?.(MOBILE_QUERY).matches ?? false,
  );
  React.useEffect(() => {
    const mediaQuery = globalThis.matchMedia?.(MOBILE_QUERY);
    if (!mediaQuery) {
      return;
    }
    const update = () => setIsMobile(mediaQuery.matches);
    update();
    mediaQuery.addEventListener("change", update);
    return () => mediaQuery.removeEventListener("change", update);
  }, []);
  return isMobile;
}

function usePrefersDark(): boolean {
  const [prefersDark, setPrefersDark] = useState(
    () => globalThis.matchMedia?.(DARK_QUERY).matches ?? false,
  );
  React.useEffect(() => {
    const mediaQuery = globalThis.matchMedia?.(DARK_QUERY);
    if (!mediaQuery) {
      return;
    }
    const update = () => setPrefersDark(mediaQuery.matches);
    update();
    mediaQuery.addEventListener("change", update);
    return () => mediaQuery.removeEventListener("change", update);
  }, []);
  return prefersDark;
}

function keypadColumns(size: number): number {
  const count = size + 1;
  return count <= 7 ? count : Math.ceil(count / 2);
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
      const difficulty = clampDifficulty(size, parseDifficulty(params));
      config.current = randomPuzzle(size, difficulty);
      params.set("difficulty", difficulty);
    }
    params.set("size", config.current.size.toString());
    params.set("config", encodeConfig(config.current));
    globalThis.history.replaceState(null, "", `?${params.toString()}`);
  }
  const [initial] = useState(() => {
    const configValue = config.current!;
    const key = encodeConfig(configValue);
    const saved = loadGameState(key);
    if (saved) {
      return { key, ...saved };
    }
    const grid = makeGrid(configValue);
    return {
      key,
      grid,
      undoStack: [grid],
      redoStack: [],
      hintCount: 0,
      cheatCount: 0,
      valid: undefined,
    };
  });
  const [grid, setGrid] = useState(initial.grid);
  const [valid, setValid] = useState<ValidationResult | undefined>(initial.valid);
  const [hint, setHint] = useState<Hint | undefined>(undefined);
  const [hintCount, setHintCount] = useState(initial.hintCount);
  const [undoStack, setUndoStack] = useState<Grid[]>(initial.undoStack);
  const [redoStack, setRedoStack] = useState<Grid[]>(initial.redoStack);
  const [cheatCount, setCheatCount] = useState(initial.cheatCount);
  const isMobile = useIsMobile();
  const prefersDark = usePrefersDark();
  const [theme, setTheme] = useState<ThemePreference>(() => loadThemePreference());
  const [activeCell, setActiveCell] = useState<{ row: number; col: number } | undefined>(undefined);
  const [currentDifficulty] = useState<Difficulty>(() =>
    clampDifficulty(grid.size, parseDifficulty(new URLSearchParams(globalThis.location.search))),
  );
  const [newGameSize, setNewGameSize] = useState(grid.size);
  const [newGameDifficulty, setNewGameDifficulty] = useState<Difficulty>(currentDifficulty);
  const [generating, setGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | undefined>(undefined);
  const newGameDialog = React.useRef<HTMLDialogElement>(null);
  const newGameTitle = React.useRef<HTMLHeadingElement>(null);

  React.useEffect(() => {
    // Native dialogs focus their first control (the Size select) on open,
    // which opens the picker on iOS. Focus the heading instead.
    newGameTitle.current?.setAttribute("autofocus", "");
  }, []);

  React.useEffect(() => {
    saveGameState(initial.key, {
      grid,
      undoStack,
      redoStack,
      hintCount,
      cheatCount,
      valid,
    });
  }, [initial.key, grid, undoStack, redoStack, hintCount, cheatCount, valid]);

  React.useLayoutEffect(() => {
    if (theme === "system") {
      delete document.documentElement.dataset.theme;
    } else {
      document.documentElement.dataset.theme = theme;
    }
    saveThemePreference(theme);
  }, [theme]);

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

  function selectCell(row: number, col: number) {
    setActiveCell({ row, col });
  }

  function enterMobileValue(value: number) {
    if (!activeCell) {
      return;
    }
    const { row, col } = activeCell;
    const cell = grid.cells[row][col];
    if (cell.fixed) {
      return;
    }
    const next = cell.value.includes(value)
      ? cell.value.filter((v) => v !== value)
      : [...cell.value, value].toSorted((a, b) => a - b);
    setCell(row, col, next);
  }

  function clearMobileCell() {
    if (!activeCell) {
      return;
    }
    const { row, col } = activeCell;
    if (grid.cells[row][col].fixed) {
      return;
    }
    setCell(row, col, []);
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

  function checkSolution(): boolean {
    if (undoStack.length === 0) {
      return false;
    }
    const [init] = undoStack;
    const solver = makeSolver(init);
    let step = solveIter(solver);
    while (step !== undefined) {
      step = solveIter(solver);
    }
    const solution = solverToCells(solver, init.cells);
    const result = validateAgainstSolution(grid, solution);
    setValid(result);
    return result.errorKeys.size === 0;
  }

  function check() {
    checkSolution();
  }

  function toggleHint() {
    if (hint !== undefined) {
      setHint(undefined);
      return;
    }
    if (!checkSolution()) {
      return;
    }
    const solver = makeSolver(grid);
    const nextHint = solveIter(solver);
    if (nextHint !== undefined) {
      setHint(nextHint);
      setHintCount((count) => count + 1);
    }
  }

  function stepSolver() {
    if (cheatCount === 0 && !globalThis.confirm("Are you sure you want to cheat?")) {
      return;
    }
    if (!checkSolution()) {
      return;
    }
    setCheatCount((count) => count + 1);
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

  function openNewGame() {
    setNewGameSize(grid.size);
    setNewGameDifficulty(clampDifficulty(grid.size, currentDifficulty));
    setGenerationError(undefined);
    newGameDialog.current?.showModal();
  }

  function closeNewGame() {
    newGameDialog.current?.close();
  }

  function startNewGame() {
    setGenerating(true);
    setGenerationError(undefined);
    const difficulty = clampDifficulty(newGameSize, newGameDifficulty);
    globalThis.setTimeout(() => {
      try {
        const config = randomPuzzle(newGameSize, difficulty);
        const encoded = encodeConfig(config);
        clearGameState(encoded);
        const params = new URLSearchParams(globalThis.location.search);
        params.set("size", config.size.toString());
        params.set("difficulty", difficulty);
        params.set("config", encoded);
        const url = new URL(globalThis.location.href);
        url.search = params.toString();
        globalThis.location.assign(url.toString());
      } catch {
        setGenerating(false);
        setGenerationError("Could not generate a puzzle. Try another option.");
      }
    });
  }

  const effectiveTheme = theme === "system" ? (prefersDark ? "dark" : "light") : theme;
  const nextTheme = effectiveTheme === "light" ? "dark" : "light";

  return (
    <div className="app">
      <h1>{valid?.solved ? "🎉 Skyscrapers 🎉" : "Skyscrapers"}</h1>
      <button
        type="button"
        className="theme-toggle"
        onClick={() => setTheme(nextTheme)}
        aria-label={`Switch to ${nextTheme} mode`}
        title={`Switch to ${nextTheme} mode`}
      >
        {effectiveTheme === "light" ? (
          <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
          </svg>
        ) : (
          <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" />
          </svg>
        )}
      </button>
      {cheatCount > 0 && (
        <p className="cheat-badge" role="status">
          you have cheated
        </p>
      )}
      <div className="board" style={{ "--size": grid.size } as CSSProperties}>
        <div className="clues clues--top">
          {grid.clues.top.map((clue, c) => (
            <ClueDiv key={`clue-top-${c}`} clue={clue} side="top" index={c} valid={valid} />
          ))}
        </div>
        <div className="clues clues--left">
          {grid.clues.left.map((clue, r) => (
            <ClueDiv key={`clue-left-${r}`} clue={clue} side="left" index={r} valid={valid} />
          ))}
        </div>
        <div className="board__grid">
          {grid.cells.map((row, r) =>
            row.map((cell, c) => (
              <CellInput
                key={`cell-${r}-${c}`}
                row={r}
                col={c}
                cell={cell}
                gridSize={grid.size}
                onSetCell={setCell}
                onSelect={selectCell}
                mobile={isMobile}
                active={isMobile && activeCell?.row === r && activeCell?.col === c}
                valid={valid}
                hint={hint}
              />
            )),
          )}
        </div>
        <div className="clues clues--right">
          {grid.clues.right.map((clue, r) => (
            <ClueDiv key={`clue-right-${r}`} clue={clue} side="right" index={r} valid={valid} />
          ))}
        </div>
        <div className="clues clues--bottom">
          {grid.clues.bottom.map((clue, c) => (
            <ClueDiv key={`clue-bottom-${c}`} clue={clue} side="bottom" index={c} valid={valid} />
          ))}
        </div>
      </div>
      <div className="controls">
        {isMobile && (
          <div
            className="keypad"
            style={{ "--columns": keypadColumns(grid.size) } as CSSProperties}
          >
            <div className="keypad__numbers" role="group" aria-label="Number pad">
              <button
                type="button"
                className="keypad__clear"
                aria-label="Clear cell"
                onClick={clearMobileCell}
                disabled={activeCell === undefined}
              >
                ∅
              </button>
              {Array.from({ length: grid.size }, (_, index) => index + 1).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => enterMobileValue(value)}
                  disabled={activeCell === undefined}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="controls__group">
          <button onClick={reset} disabled={undoStack.length < 2}>
            Reset
          </button>
          <button onClick={undo} disabled={undoStack.length < 2}>
            Undo
          </button>
          <button onClick={redo} disabled={redoStack.length === 0}>
            Redo
          </button>
          <button onClick={openNewGame}>New</button>
        </div>
        <div className="controls__group controls__group--assist">
          <button onClick={check} disabled={undoStack.length === 0 || valid?.solved}>
            Check
          </button>
          <button onClick={toggleHint} disabled={valid?.solved}>
            Hint ({hintCount})
          </button>
          <button onClick={stepSolver} disabled={valid?.solved}>
            Cheat
          </button>
        </div>
      </div>
      <dialog
        ref={newGameDialog}
        className="modal"
        onCancel={(event) => {
          if (generating) {
            event.preventDefault();
          }
        }}
        onClose={() => {
          setGenerating(false);
          setGenerationError(undefined);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget && !generating) {
            event.currentTarget.close();
          }
        }}
      >
        <form
          className="modal__panel"
          onSubmit={(event) => {
            event.preventDefault();
            startNewGame();
          }}
        >
          <h2 className="modal__title" id="new-game-title" ref={newGameTitle} tabIndex={-1}>
            New Game
          </h2>
          <label className="modal__field">
            <span>Size</span>
            <select
              value={newGameSize}
              onChange={(event) => {
                const size = Number(event.target.value);
                setNewGameSize(size);
                setNewGameDifficulty((difficulty) => clampDifficulty(size, difficulty));
              }}
              disabled={generating}
            >
              {GAME_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size} × {size}
                </option>
              ))}
            </select>
          </label>
          <label className="modal__field">
            <span>Difficulty</span>
            <select
              value={newGameDifficulty}
              onChange={(event) => setNewGameDifficulty(event.target.value as Difficulty)}
              disabled={generating}
            >
              {DIFFICULTIES.map((difficulty) => (
                <option
                  key={difficulty.value}
                  value={difficulty.value}
                  disabled={!isDifficultyAvailable(newGameSize, difficulty.value)}
                >
                  {difficulty.label}
                </option>
              ))}
            </select>
          </label>
          {generationError !== undefined && (
            <p className="modal__error" role="alert">
              {generationError}
            </p>
          )}
          <div className="modal__actions">
            <button type="button" onClick={closeNewGame} disabled={generating}>
              Cancel
            </button>
            <button type="submit" disabled={generating}>
              {generating ? "Generating…" : "Start"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}

export default App;
