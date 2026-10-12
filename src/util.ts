/**
 * Counts the number of set bits (1s) in a 32-bit integer.
 */
export function popcount(n: number): number {
  let count = 0;
  let nn = n;
  while (nn !== 0) {
    nn &= nn - 1;
    count++;
  }
  return count;
}

/**
 * Counts the number of "visible" values in the array.
 */
export function countVisible(values: number[]): number {
  let max = 0;
  let visible = 0;
  for (const value of values) {
    if (value > max) {
      visible++;
      max = value;
    }
  }
  return visible;
}
