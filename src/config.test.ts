import { describe, it, expect } from "vitest";
import { parseConfig } from "./config";
import type { Config } from "./types";

describe("parseConfig", () => {
  it("parses a config", () => {
    expect(parseConfig("s5-t1.2-b.2.5-l3-rxx4-c123-c(2,4)5")).toStrictEqual({
      size: 5,
      constraints: [
        { kind: "edge", side: "top", index: 0, value: 1 },
        { kind: "edge", side: "top", index: 2, value: 2 },
        { kind: "edge", side: "bottom", index: 1, value: 2 },
        { kind: "edge", side: "bottom", index: 3, value: 5 },
        { kind: "edge", side: "left", index: 0, value: 3 },
        { kind: "edge", side: "right", index: 2, value: 4 },
        { kind: "cell", row: 1, col: 2, value: 3 },
        { kind: "cell", row: 2, col: 4, value: 5 },
      ],
    } satisfies Config);
  });
});
