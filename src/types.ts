/**
 * A cell may be empty, a list of pencil marks, a mutable value, or a fixed
 * value.
 */
export type Cell = {
  fixed: boolean;
  value: number[];
};

/**
 * A clue is the number of visible skyscrapers from the specified position,
 * which is a row index for horizontal clues, and a column index for vertical
 * clues.
 */
export type Clue = {
  count: number | null;
};

/**
 * A full set of clues, for each border.
 */
export type Clues = {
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
export type Grid = {
  size: number;
  clues: Clues;
  cells: Cell[][];
};

/** A side of the puzzle. */
export type Side = "top" | "bottom" | "left" | "right";

/** A puzzle constraint. */
export type Constraint =
  | {
      kind: "edge";
      side: Side;
      index: number;
      value: number;
    }
  | {
      kind: "cell";
      row: number;
      col: number;
      value: number;
    };

/** A game configuration. */
export type Config = {
  size: number;
  constraints: Constraint[];
};

export type Pos = {
  row: number;
  col: number;
};

/** A solver hint about where to look for the next constraint. */
export type Hint =
  | {
      kind: "row";
      rows: number[];
    }
  | {
      kind: "col";
      cols: number[];
    }
  | {
      kind: "fish";
      rows: number[];
      cols: number[];
      value: number;
    }
  | {
      kind: "chain";
      start: Pos;
      end: Pos;
      value: number;
    };
export type HintKind = Hint["kind"];
export type Difficulty = "easy" | "hard" | "extreme";

/** A validation error. */
export type ValidationError =
  | {
      kind: "cell";
      row: number;
      col: number;
    }
  | {
      kind: "clue";
      side: Side;
      index: number;
    };

export type ValidationResult = {
  solved: boolean;
  errorKeys: Set<string>;
};
