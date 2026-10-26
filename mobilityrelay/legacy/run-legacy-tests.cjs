/* Node runner for the ORIGINAL browser test suite (cac-product/tests/engine.test.html).
 * The check bodies below are copied from that file; only the DOM reporting was
 * replaced with console output so it can run headless and in CI.
 * Usage: node legacy/run-legacy-tests.cjs   (exit code 1 on any failure)
 */
const Engine = require('./engine.js');
let pass = 0, fail = 0;
function check(name, ok, detail = '') { console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' (' + detail + ')' : '')); ok ? pass++ : fail++; }
function perms(n) { if (n === 0) return [[]]; const o = []; for (const p of perms(n - 1)) for (let i = 0; i <= p.length; i++) { const q = p.slice(); q.splice(i, 0, n - 1); o.push(q); } return o; }

// 1. Hungarian equals brute force
let mism = 0;
for (let s = 1; s <= 300; s++) { const r = Engine.rng(s), n = 1 + Math.floor(r() * 6);
  const a = Array.from({length: n}, () => Array.from({length: n}, () => Math.round(r() * 200 - 100)));
  const asg = Engine.hungarian(a), c = asg.reduce((t, j, i) => t + a[i][j], 0);
  let best = Infinity; for (const p of perms(n)) best = Math.min(best, p.reduce((t, j, i) => t + a[i][j], 0));
  if (c !== best) mism++; }
check('Hungarian solver matches brute force on 300 random matrices', mism === 0, mism + ' mismatches');

// 2. Constraints never violated, one item per request
let viol = 0, dup = 0;
for (let s = 0; s < 300; s++) { const {items, requests} = Engine.generate(s, 24, 32, 0.2);
  for (const res of [Engine.optimize(items, requests), Engine.fcfs(items, requests)]) {
    const im = new Map(items.map(i => [i.id, i])), rm = new Map(requests.map(r => [r.id, r])), si = new Set(), sr = new Set();
    for (const m of res.matches) { if (!Engine.feasible(im.get(m.itemId), rm.get(m.requestId))) viol++; if (si.has(m.itemId) || sr.has(m.requestId)) dup++; si.add(m.itemId); sr.add(m.requestId); } } }
check('No match breaks a hard constraint (approved, type, weight, seat width)', viol === 0, viol + ' violations');
check('No item or request is used twice', dup === 0, dup + ' duplicates');

// 3. Pending items never matched
const it = {id:'X', type:'Walker', seatWidth:null, weightLimit:300, town:'Charlotte', status:'pending'};
const rq = {id:'Y', accepts:['Walker'], seatWidth:null, weight:150, urgency:3, waiting:5, town:'Charlotte', status:'open'};
check('Item pending inspection is never matched', Engine.optimize([it], [rq]).matches.length === 0);
check('Approved item is matched once inspected', Engine.optimize([{...it, status:'approved'}], [rq]).matches.length === 1);

// 4. Optimizer never fills fewer than FCFS
let worse = 0;
for (let s = 0; s < 300; s++) { const {items, requests} = Engine.generate(1000 + s, 20, 28); if (Engine.optimize(items, requests).matches.length < Engine.fcfs(items, requests).matches.length) worse++; }
check('Optimizer fills at least as many requests as first-come in 300 scenarios', worse === 0, worse + ' worse');

// 5. Seat tolerance
const ch = {id:'C', type:'Manual wheelchair', seatWidth:18, weightLimit:300, town:'Charlotte', status:'approved'};
check('Seat width within 1 inch is allowed', Engine.feasible(ch, {...rq, accepts:['Manual wheelchair'], seatWidth:17}));
check('Seat width 2 inches off is rejected', !Engine.feasible(ch, {...rq, accepts:['Manual wheelchair'], seatWidth:16}));
check('Weight over the limit is rejected', !Engine.feasible(ch, {...rq, accepts:['Manual wheelchair'], seatWidth:18, weight:320}));

// 6. Determinism
check('Same seed gives the same scenario', JSON.stringify(Engine.generate(42)) === JSON.stringify(Engine.generate(42)));

console.log(`${pass} passed, ${fail} failed`);

// README experiment reproduction
const x = Engine.experiment(200, 2026, 24, 32);
console.log('\nREADME experiment (200 scenarios, 24 items, 32 requests, seeds 2026-2225):');
console.log('  FCFS filled', x.fcfs.meanFilled.toFixed(2), '| opt filled', x.opt.meanFilled.toFixed(2));
console.log('  FCFS urgent', (x.fcfs.urgentRate * 100).toFixed(1) + '%', '| opt urgent', (x.opt.urgentRate * 100).toFixed(1) + '%');
console.log('  FCFS miles', x.fcfs.meanMiles.toFixed(1), '| opt miles', x.opt.meanMiles.toFixed(1));
console.log('  optMore', x.optMore, 'ties', x.ties, 'fcfsMore', x.fcfsMore);
process.exitCode = fail ? 1 : 0;
