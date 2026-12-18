import { describe, test, expect } from "vitest";
import permute from "./permute";

describe("permute", () => {
  test("permutes an array", () => {
    expect(permute([1, 2, 3])).toStrictEqual([
      [1, 2, 3],
      [2, 1, 3],
      [3, 1, 2],
      [1, 3, 2],
      [2, 3, 1],
      [3, 2, 1],
    ]);
  });
});
