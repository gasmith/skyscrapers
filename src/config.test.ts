import { describe, expect, test } from "vitest";
import { encodeConfig, parseConfig } from "./config";
import type { Config } from "./types";

describe("parseConfig", () => {
  test("parses a config", () => {
    expect(parseConfig("s5-t1.2-b.2.5-l3-rxx4-c123-c(2,4)5")).toStrictEqual({
      size: 5,
      clues: {
        top: [1, undefined, 2, undefined, undefined],
        bottom: [undefined, 2, undefined, 5, undefined],
        left: [3, undefined, undefined, undefined, undefined],
        right: [undefined, undefined, 4, undefined, undefined],
      },
      givens: [
        [undefined, undefined, undefined, undefined, undefined],
        [undefined, undefined, 3, undefined, undefined],
        [undefined, undefined, undefined, undefined, 5],
        [undefined, undefined, undefined, undefined, undefined],
        [undefined, undefined, undefined, undefined, undefined],
      ],
    } satisfies Config);
  });

  test("infers size from clues and givens when omitted", () => {
    expect(parseConfig("t.4..2-c202")).toStrictEqual({
      size: 5,
      clues: {
        top: [undefined, 4, undefined, undefined, 2],
        bottom: [undefined, undefined, undefined, undefined, undefined],
        left: [undefined, undefined, undefined, undefined, undefined],
        right: [undefined, undefined, undefined, undefined, undefined],
      },
      givens: [
        [undefined, undefined, undefined, undefined, undefined],
        [undefined, undefined, undefined, undefined, undefined],
        [2, undefined, undefined, undefined, undefined],
        [undefined, undefined, undefined, undefined, undefined],
        [undefined, undefined, undefined, undefined, undefined],
      ],
    } satisfies Config);
  });

  test("drops out-of-range clues and givens", () => {
    const config = parseConfig("s3-t49-c305-c111");
    expect(config.clues.top).toStrictEqual([undefined, undefined, undefined]);
    expect(config.givens).toStrictEqual([
      [undefined, undefined, undefined],
      [undefined, 1, undefined],
      [undefined, undefined, undefined],
    ]);
  });
});

describe("encodeConfig", () => {
  test("encodes clues and givens canonically", () => {
    const config = parseConfig("s5-c423-t1.2-c103-l3-b.2.5-rxx4-c(2,4)5");
    expect(encodeConfig(config)).toBe("s5-t1.2-b.2.5-l3-r..4-c103-c245-c423");
  });

  test("omits sides with no clues and trims trailing empty clue slots", () => {
    const config = parseConfig("s4-t1.2.-b..3.-l..4.-r....-c123-c232");
    expect(encodeConfig(config)).toBe("s4-t1.2-b..3-l..4-c123-c232");
  });

  test("round-trips parsed configs", () => {
    const config = parseConfig("s4-t1.2.-b..3.-l4...-r....-c123-c232");
    expect(parseConfig(encodeConfig(config))).toStrictEqual(config);
  });
});
