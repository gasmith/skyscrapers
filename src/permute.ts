/** Swap two elements in the array. */
function swap(arr: unknown[], i: number, j: number) {
  const v = arr[i];
  arr[i] = arr[j];
  arr[j] = v;
}

/** Recursive step for Heap's algorithm. */
function permuteInner<T>(arr: T[], k: number, result: T[][]) {
  if (k === 1) {
    result.push([...arr]);
    return;
  }
  permuteInner(arr, k - 1, result);
  for (let i = 0; i < k - 1; ++i) {
    if (k % 2 === 0) {
      swap(arr, i, k - 1);
    } else {
      swap(arr, 0, k - 1);
    }
    permuteInner(arr, k - 1, result);
  }
}

/** Heap's algorithm to generate all permutations of an array. */
export default function permute<T>(arr: T[]): T[][] {
  const result: T[][] = [];
  permuteInner(arr, arr.length, result);
  return result;
}
