/** Reproduce the original README experiment and print a comparison. Usage: npm run experiment */
import { README_EXPERIMENT, runExperiment } from '../src/lib/engine/experiment';
import { benchmark } from '../src/lib/engine/benchmark';

for (const mode of ['legacy', 'v2'] as const) {
  const x = runExperiment({ ...README_EXPERIMENT, mode });
  console.log(`\n[${mode}] 200 scenarios, 24 items, 32 requests, seeds 2026-2225`);
  console.log(`  requests filled     FCFS ${x.fcfs.meanFilled.toFixed(2)}   MobilityRelay ${x.opt.meanFilled.toFixed(2)}   (published 20.60 / 21.05)`);
  console.log(`  urgent filled       FCFS ${(x.fcfs.urgentRate * 100).toFixed(1)}%  MobilityRelay ${(x.opt.urgentRate * 100).toFixed(1)}%  (published 64.8% / 91.8%)`);
  console.log(`  miles per match     FCFS ${x.fcfs.meanMiles.toFixed(1)}    MobilityRelay ${x.opt.meanMiles.toFixed(1)}    (published 13.5 / 12.2)`);
  console.log(`  more/tied/fewer     ${x.optMore}/${x.ties}/${x.fcfsMore}  (published 77/123/0)`);
  console.log(`  per-scenario diff   mean ${x.diff.mean.toFixed(3)} median ${x.diff.median} sd ${x.diff.sd.toFixed(3)} range ${x.diff.min}..${x.diff.max}`);
}
console.log('\nSolver benchmark (median of 5 seeded runs, this machine):');
for (const b of benchmark()) console.log(`  ${b.items} x ${b.requests} (n=${b.matrix}): median ${b.medianMs.toFixed(2)} ms, min ${b.minMs.toFixed(2)}, max ${b.maxMs.toFixed(2)}`);
