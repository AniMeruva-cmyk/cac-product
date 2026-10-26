import { describe, expect, it } from 'vitest';
import { assignmentCost, hungarian } from '@/lib/engine/hungarian';
import { rng } from '@/lib/engine/simulate';

function permutations(n: number): number[][] {
  if (n === 0) return [[]];
  const out: number[][] = [];
  for (const p of permutations(n - 1)) for (let i = 0; i <= p.length; i++) { const q = p.slice(); q.splice(i, 0, n - 1); out.push(q); }
  return out;
}
function bruteForceMin(a: number[][]): number {
  let best = Infinity;
  for (const p of permutations(a.length)) best = Math.min(best, assignmentCost(a, p));
  return best;
}

describe('hungarian()', () => {
  it('returns an empty assignment for an empty matrix', () => {
    expect(hungarian([])).toEqual([]);
  });

  it('solves a 1×1 matrix', () => {
    expect(hungarian([[7]])).toEqual([0]);
  });

  it('solves a known 3×3 example', () => {
    const a = [
      [4, 1, 3],
      [2, 0, 5],
      [3, 2, 2],
    ];
    const asg = hungarian(a);
    expect(assignmentCost(a, asg)).toBe(5); // 1 + 2 + 2
  });

  it('returns a permutation (each column used exactly once)', () => {
    const r = rng(9);
    for (let t = 0; t < 50; t++) {
      const n = 1 + Math.floor(r() * 9);
      const a = Array.from({ length: n }, () => Array.from({ length: n }, () => Math.round(r() * 1000 - 500)));
      const asg = hungarian(a);
      expect(new Set(asg).size).toBe(n);
      expect(asg.every((j) => j >= 0 && j < n)).toBe(true);
    }
  });

  it('matches brute force on 500 random integer matrices up to 7×7', () => {
    let mismatches = 0;
    for (let s = 1; s <= 500; s++) {
      const r = rng(s);
      const n = 1 + Math.floor(r() * 7);
      const a = Array.from({ length: n }, () => Array.from({ length: n }, () => Math.round(r() * 200 - 100)));
      if (assignmentCost(a, hungarian(a)) !== bruteForceMin(a)) mismatches++;
    }
    expect(mismatches).toBe(0);
  });

  it('matches brute force on matrices shaped like MobilityRelay costs (large negatives and zero padding)', () => {
    let mismatches = 0;
    for (let s = 1; s <= 200; s++) {
      const r = rng(1000 + s);
      const n = 2 + Math.floor(r() * 5);
      const a = Array.from({ length: n }, () =>
        Array.from({ length: n }, () => (r() < 0.45 ? 0 : -(100000 + 120 * (1 + Math.floor(r() * 3)) + 2 * Math.floor(r() * 40)) + r() * 40)),
      );
      if (Math.abs(assignmentCost(a, hungarian(a)) - bruteForceMin(a)) > 1e-6) mismatches++;
    }
    expect(mismatches).toBe(0);
  });

  it('rejects non-square or non-finite input', () => {
    expect(() => hungarian([[1, 2]])).toThrow();
    expect(() => hungarian([[Infinity]])).toThrow();
  });
});
