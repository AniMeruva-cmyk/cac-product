/**
 * Hungarian algorithm (Kuhn–Munkres with dual potentials) for the square
 * minimum-cost assignment problem.
 *
 * Input:  an n×n cost matrix `a` (finite numbers; rows = workers, cols = jobs).
 * Output: rowToCol[i] = column assigned to row i. Every row gets exactly one
 *         column and every column exactly one row (a perfect matching), and
 *         the sum of a[i][rowToCol[i]] is minimal over all n! permutations.
 *
 * Complexity: O(n³) time, O(n) extra memory besides the matrix.
 *
 * This is a line-by-line TypeScript port of the solver in the original
 * prototype. It is verified against brute force (all permutations) on random
 * matrices in tests/unit/hungarian.test.ts, and against the original
 * JavaScript on 300+ seeded scenarios in tests/unit/legacy-parity.test.ts.
 *
 * How it works, briefly: rows are added one at a time. For each new row the
 * algorithm grows a shortest augmenting path through "reduced costs"
 * a[i][j] − u[i] − v[j] (which stay ≥ 0), adjusting the potentials u, v by the
 * smallest slack `delta` each step, until it reaches a free column. It then
 * flips the path, so the matching grows by one while staying optimal.
 */
export function hungarian(a: number[][]): number[] {
  const n = a.length;
  if (n === 0) return [];
  for (const row of a) {
    if (row.length !== n) throw new Error('Cost matrix must be square');
    for (const x of row) if (!Number.isFinite(x)) throw new Error('Cost matrix entries must be finite');
  }
  const INF = Infinity;
  const u = new Float64Array(n + 1);
  const v = new Float64Array(n + 1);
  const p = new Int32Array(n + 1); // p[j] = row matched to column j (1-based, 0 = none)
  const way = new Int32Array(n + 1); // predecessor column on the augmenting path
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Float64Array(n + 1).fill(INF);
    const used = new Uint8Array(n + 1);
    do {
      used[j0] = 1;
      const i0 = p[j0]!;
      let delta = INF;
      let j1 = 0;
      const rowI0 = a[i0 - 1]!;
      for (let j = 1; j <= n; j++) {
        if (used[j]) continue;
        const cur = rowI0[j - 1]! - u[i0]! - v[j]!;
        if (cur < minv[j]!) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j]! < delta) {
          delta = minv[j]!;
          j1 = j;
        }
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) {
          u[p[j]!] = u[p[j]!]! + delta;
          v[j] = v[j]! - delta;
        } else {
          minv[j] = minv[j]! - delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0]!;
      p[j0] = p[j1]!;
      j0 = j1;
    } while (j0);
  }
  const rowToCol = new Array<number>(n).fill(-1);
  for (let j = 1; j <= n; j++) if (p[j]) rowToCol[p[j]! - 1] = j - 1;
  return rowToCol;
}

/** Total cost of an assignment. */
export function assignmentCost(a: number[][], rowToCol: number[]): number {
  return rowToCol.reduce((s, j, i) => s + a[i]![j]!, 0);
}
