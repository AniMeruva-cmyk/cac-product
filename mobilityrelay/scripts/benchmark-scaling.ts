/**
 * Scaling benchmark for the optimizer (v3 constraints, synthetic data).
 * Run: npx tsx scripts/benchmark-scaling.ts
 * Prints median wall time over 3 runs per size on this machine. The historical
 * README benchmark (scripts/reproduce-readme-experiment.ts) is unchanged.
 */
import { generateScenario, optimize } from '../src/lib/engine';

const sizes: [number, number][] = [[50, 70], [100, 140], [200, 280], [300, 400], [500, 700], [800, 1000], [1000, 1400]];
console.log('items x requests | median ms | fills');
for (const [i, r] of sizes) {
  const sc = generateScenario(4242 + i, { items: i, requests: r });
  const times: number[] = [];
  let fills = 0;
  for (let k = 0; k < 3; k++) {
    const t0 = performance.now();
    fills = optimize(sc.items, sc.requests).matches.length;
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  console.log(`${String(i).padStart(5)} x ${String(r).padEnd(5)} | ${times[1]!.toFixed(0).padStart(8)} | ${fills}`);
}
