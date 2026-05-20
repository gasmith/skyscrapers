/**
 * A cell may be empty, a list of pencil marks, a mutable value, or a fixed
 * value.
 */
export type Cell = {
  fixed: boolean;
  value: number[];
  error: boolean;
};

/**
 * A clue is the number of visible skyscrapers from the specified position,
 * which is a row index for horizontal clues, and a column index for vertical
 * clues.
 */
export type Clue = {
  count: number | null;
  error: boolean;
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
  solved: boolean;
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
      kind: "given";
      row: number;
      col: number;
      value: number;
    };

/** A configured clue. */
export type ConfigClue = {
  pos: number;
  count: number;
};

/** A full set of configured clues. */
export type ConfigClues = {
  top: ConfigClue[];
  bottom: ConfigClue[];
  left: ConfigClue[];
  right: ConfigClue[];
};

/** A configured cell value. */
export type ConfigCell = {
  row: number;
  col: number;
  value: number;
};

/** A game configuration. */
export type Config = {
  size: number;
  clues: ConfigClues;
  fixedCells: ConfigCell[];
};
