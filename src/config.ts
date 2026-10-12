import type { Config, Constraint, Side } from "./types";

function parseEdgeConstraints(constraints: Constraint[], side: Side, s: string) {
  for (let i = 0; i < s.length; ++i) {
    const value = Math.trunc(Number(s[i]));
    if (Number.isNaN(value)) {
      continue;
    }
    constraints.push({ kind: "edge", side, index: i, value });
  }
}

function parseCellConstraint(constraints: Constraint[], s: string) {
  const parts = s
    .split("")
    .map((v) => Math.trunc(Number(v)))
    .filter((v) => !Number.isNaN(v));
  if (parts.length === 3) {
    const [row, col, value] = parts;
    constraints.push({ kind: "cell", row, col, value });
  }
}

export function parseConfig(s: string): Config {
  let size = 0;
  const constraints: Constraint[] = [];
  const parts = s.split("-");
  for (const part of parts) {
    if (!part) {
      continue;
    }
    const value = part.slice(1);
    switch (part[0].toLowerCase()) {
      case "s":
        size = Math.trunc(Number(value));
        break;
      case "t":
        parseEdgeConstraints(constraints, "top", value);
        break;
      case "b":
        parseEdgeConstraints(constraints, "bottom", value);
        break;
      case "l":
        parseEdgeConstraints(constraints, "left", value);
        break;
      case "r":
        parseEdgeConstraints(constraints, "right", value);
        break;
      case "c":
        parseCellConstraint(constraints, value);
        break;
      default:
        break;
    }
  }
  if (size === 0) {
    const maxIndex = constraints
      .map((c) => (c.kind === "edge" ? c.index : Math.max(c.row, c.col)))
      .reduce((a, b) => Math.max(a, b), Number.NEGATIVE_INFINITY);
    if (maxIndex >= 0) {
      size = maxIndex + 1;
    }
  }
  return { size, constraints };
}

export function encodeConfig(c: Config): string {
  const parts = [`s${c.size}`];
  const zeroes: number[] = Array.from({ length: c.size });
  zeroes.fill(0);
  const edgeConstraints: Record<Side, number[]> = {
    top: [...zeroes],
    bottom: [...zeroes],
    left: [...zeroes],
    right: [...zeroes],
  };
  const cellConstraints = new Array<{
    row: number;
    col: number;
    value: number;
  }>();
  for (const constraint of c.constraints) {
    switch (constraint.kind) {
      case "edge": {
        const { side, index } = constraint;
        edgeConstraints[side][index] = constraint.value;
        break;
      }
      case "cell": {
        const { row, col, value } = constraint;
        cellConstraints.push({ row, col, value });
        break;
      }
    }
  }
  for (const [side, values] of Object.entries(edgeConstraints)) {
    let [s] = side;
    for (const v of values) {
      s += v === 0 ? "." : v;
    }
    parts.push(s);
  }
  for (const { row, col, value } of cellConstraints) {
    parts.push(`c${row}${col}${value}`);
  }
  return parts.join("-");
}
