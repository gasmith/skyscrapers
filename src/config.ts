import type { Config, Side } from "./types";

const SIDES: Side[] = ["top", "bottom", "left", "right"];
const SIDE_BY_LETTER = {
  t: "top",
  b: "bottom",
  l: "left",
  r: "right",
} as const satisfies Record<string, Side>;
const SIDE_INITIAL: Record<Side, string> = {
  top: "t",
  bottom: "b",
  left: "l",
  right: "r",
};

function emptyCounts(size: number): Array<number | undefined> {
  return Array.from({ length: size }, () => undefined);
}

function parseEdgeClues(s: string): Array<{ index: number; value: number }> {
  const clues: Array<{ index: number; value: number }> = [];
  for (let i = 0; i < s.length; ++i) {
    const ch = s[i];
    if (ch >= "0" && ch <= "9") {
      clues.push({ index: i, value: Number(ch) });
    }
  }
  return clues;
}

function parseCellConstraint(s: string): { row: number; col: number; value: number } | undefined {
  const digits = s.match(/\d/g)?.map(Number);
  if (!digits || digits.length !== 3) {
    return undefined;
  }
  const [row, col, value] = digits;
  return { row, col, value };
}

export function parseConfig(s: string): Config {
  let size: number | undefined;
  const parsedClues: Array<{ side: Side; index: number; value: number }> = [];
  const parsedGivens: Array<{ row: number; col: number; value: number }> = [];
  let maxIndex = -1;

  for (const part of s.split("-")) {
    if (!part) {
      continue;
    }
    const letter = part[0].toLowerCase();
    const rest = part.slice(1);
    switch (letter) {
      case "s": {
        const parsed = Math.trunc(Number(rest));
        if (Number.isFinite(parsed) && parsed > 0) {
          size = parsed;
        }
        break;
      }
      case "t":
      case "b":
      case "l":
      case "r": {
        const side = SIDE_BY_LETTER[letter];
        for (const clue of parseEdgeClues(rest)) {
          parsedClues.push({ side, index: clue.index, value: clue.value });
          maxIndex = Math.max(maxIndex, clue.index);
        }
        break;
      }
      case "c": {
        const given = parseCellConstraint(rest);
        if (given) {
          parsedGivens.push(given);
          maxIndex = Math.max(maxIndex, given.row, given.col);
        }
        break;
      }
      default:
        break;
    }
  }

  const resolvedSize = size ?? maxIndex + 1;
  const clues: Record<Side, Array<number | undefined>> = {
    top: emptyCounts(resolvedSize),
    bottom: emptyCounts(resolvedSize),
    left: emptyCounts(resolvedSize),
    right: emptyCounts(resolvedSize),
  };
  for (const { side, index, value } of parsedClues) {
    if (index < resolvedSize && value >= 1 && value <= resolvedSize) {
      clues[side][index] = value;
    }
  }

  const givens: Array<Array<number | undefined>> = Array.from({ length: resolvedSize }, () =>
    emptyCounts(resolvedSize),
  );
  for (const { row, col, value } of parsedGivens) {
    if (row < resolvedSize && col < resolvedSize && value >= 1 && value <= resolvedSize) {
      givens[row][col] = value;
    }
  }

  return { size: resolvedSize, clues, givens };
}

export function encodeConfig(config: Config): string {
  const parts = [`s${config.size}`];
  for (const side of SIDES) {
    let lastClue = -1;
    for (let i = 0; i < config.size; ++i) {
      if (config.clues[side][i] !== undefined) {
        lastClue = i;
      }
    }
    if (lastClue === -1) {
      continue;
    }
    let encoded = SIDE_INITIAL[side];
    for (let i = 0; i <= lastClue; ++i) {
      const count = config.clues[side][i];
      encoded += count === undefined ? "." : String(count);
    }
    parts.push(encoded);
  }
  for (let row = 0; row < config.size; ++row) {
    for (let col = 0; col < config.size; ++col) {
      const value = config.givens[row][col];
      if (value !== undefined) {
        parts.push(`c${row}${col}${value}`);
      }
    }
  }
  return parts.join("-");
}
