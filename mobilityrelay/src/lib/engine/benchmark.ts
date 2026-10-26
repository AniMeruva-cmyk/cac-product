import { optimize } from './allocate';
import { describe as stats } from './metrics';
import { generateScenario } from './simulate';

export interface BenchRow {
  items: number;
  requests: number;
  matrix: number;
  medianMs: number;
  minMs: number;
  maxMs: number;
  reps: number;
}

export const BENCH_SIZES: ReadonlyArray<readonly [number, number]> = [
  [10, 15],
  [25, 35],
  [50, 70],
  [100, 140],
  [200, 280],
  [300, 400],
];

/** Measure optimize() wall time on seeded scenarios. Real measurements on the current machine. */
export function benchmark(sizes: ReadonlyArray<readonly [number, number]> = BENCH_SIZES, reps = 5): BenchRow[] {
  return sizes.map(([ni, nr]) => {
    const times: number[] = [];
    for (let k = 0; k < reps; k++) {
      const sc = generateScenario(7000 + k, { items: ni, requests: nr });
      const r = optimize(sc.items, sc.requests);
      times.push(r.ms);
    }
    const s = stats(times);
    return { items: ni, requests: nr, matrix: Math.max(ni, nr), medianMs: s.median, minMs: s.min, maxMs: s.max, reps };
  });
}
