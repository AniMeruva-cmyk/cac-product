/* LEGACY ENGINE — verbatim copy of the <script> engine block from the original
 * prototype (cac-product/index.html and cac-product/tests/engine.test.html,
 * which contain identical copies). Kept unmodified so the README experiment
 * can be reproduced exactly and compared against the TypeScript port.
 * Do not edit. See docs/EXISTING_SYSTEM_AUDIT.md.
 */
/* MobilityRelay matching engine
 * Allocates inspected, approved mobility equipment to open requests.
 * - feasibility: hard constraints (approved, type, weight limit, seat width)
 * - optimize(): minimum-cost assignment via the Hungarian algorithm
 * - fcfs(): first-come, first-served baseline (nearest suitable free item)
 * All data in the demo is simulated.
 */
const Engine = (() => {
  const TOWNS = {
    'Charlotte':    [35.2271, -80.8431],
    'Matthews':     [35.1168, -80.7237],
    'Mint Hill':    [35.1796, -80.6473],
    'Monroe':       [34.9854, -80.5495],
    'Indian Trail': [35.0768, -80.6692],
    'Waxhaw':       [34.9246, -80.7434],
    'Pineville':    [35.0832, -80.8923],
    'Huntersville': [35.4107, -80.8429],
    'Concord':      [35.4088, -80.5795],
    'Kannapolis':   [35.4874, -80.6217],
    'Gastonia':     [35.2621, -81.1873],
    'Mooresville':  [35.5849, -80.8101],
  };
  const TOWN_NAMES = Object.keys(TOWNS);

  const TYPES = ['Manual wheelchair', 'Transport chair', 'Rollator', 'Walker', 'Knee scooter', 'Shower chair'];
  const SEATED = new Set(['Manual wheelchair', 'Transport chair']);
  const isSeated = t => SEATED.has(t);

  // Cost weights (documented in the README and build plan)
  const W = { match: 100000, urgency: 120, waiting: 2, mile: 1, seatInch: 4 };
  const SEAT_TOLERANCE = 1; // inches

  function miles(a, b) {
    const p = TOWNS[a], q = TOWNS[b];
    if (!p || !q) return 0;
    const R = 3958.8, rad = Math.PI / 180;
    const dLat = (q[0] - p[0]) * rad, dLon = (q[1] - p[1]) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(p[0] * rad) * Math.cos(q[0] * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  function feasible(item, req) {
    if (item.status !== 'approved') return false;
    if (req.status && req.status !== 'open') return false;
    if (!req.accepts.includes(item.type)) return false;
    if (item.weightLimit < req.weight) return false;
    if (isSeated(item.type)) {
      if (req.seatWidth == null || item.seatWidth == null) return false;
      if (Math.abs(item.seatWidth - req.seatWidth) > SEAT_TOLERANCE) return false;
    }
    return true;
  }

  function pairCost(item, req) {
    const d = miles(item.town, req.town);
    const fit = isSeated(item.type) ? Math.abs(item.seatWidth - req.seatWidth) : 0;
    return -(W.match + W.urgency * req.urgency + W.waiting * req.waiting) + W.mile * d + W.seatInch * fit;
  }

  // Hungarian algorithm (Kuhn–Munkres with potentials), square n×n, minimisation.
  // Returns rowToCol array. O(n^3).
  function hungarian(a) {
    const n = a.length;
    const INF = Infinity;
    const u = new Float64Array(n + 1), v = new Float64Array(n + 1);
    const p = new Int32Array(n + 1), way = new Int32Array(n + 1);
    for (let i = 1; i <= n; i++) {
      p[0] = i;
      let j0 = 0;
      const minv = new Float64Array(n + 1).fill(INF);
      const used = new Uint8Array(n + 1);
      do {
        used[j0] = 1;
        const i0 = p[j0];
        let delta = INF, j1 = 0;
        for (let j = 1; j <= n; j++) {
          if (used[j]) continue;
          const cur = a[i0 - 1][j - 1] - u[i0] - v[j];
          if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
          if (minv[j] < delta) { delta = minv[j]; j1 = j; }
        }
        for (let j = 0; j <= n; j++) {
          if (used[j]) { u[p[j]] += delta; v[j] -= delta; }
          else minv[j] -= delta;
        }
        j0 = j1;
      } while (p[j0] !== 0);
      do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
    }
    const rowToCol = new Array(n).fill(-1);
    for (let j = 1; j <= n; j++) if (p[j]) rowToCol[p[j] - 1] = j - 1;
    return rowToCol;
  }

  function describe(item, req) {
    return { itemId: item.id, requestId: req.id, miles: miles(item.town, req.town) };
  }

  // Optimised allocation. Rows = items, cols = requests, padded to square with 0 (unassigned).
  function optimize(items, requests) {
    const t0 = now();
    const its = items.filter(i => i.status === 'approved');
    const rqs = requests.filter(r => !r.status || r.status === 'open');
    const n = Math.max(its.length, rqs.length);
    if (n === 0) return { matches: [], ms: 0 };
    const cost = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) =>
        (i < its.length && j < rqs.length && feasible(its[i], rqs[j])) ? pairCost(its[i], rqs[j]) : 0));
    const asg = hungarian(cost);
    const matches = [];
    asg.forEach((j, i) => {
      if (i < its.length && j >= 0 && j < rqs.length && feasible(its[i], rqs[j])) matches.push(describe(its[i], rqs[j]));
    });
    return { matches, ms: now() - t0 };
  }

  // Baseline: requests in arrival order (longest waiting first); each takes the nearest suitable free item.
  function fcfs(items, requests) {
    const t0 = now();
    const free = items.filter(i => i.status === 'approved');
    const taken = new Set();
    const order = requests.filter(r => !r.status || r.status === 'open')
      .slice().sort((a, b) => b.waiting - a.waiting || String(a.id).localeCompare(String(b.id)));
    const matches = [];
    for (const r of order) {
      let best = null, bestKey = Infinity;
      for (const it of free) {
        if (taken.has(it.id) || !feasible(it, r)) continue;
        const fit = isSeated(it.type) ? Math.abs(it.seatWidth - r.seatWidth) : 0;
        const key = miles(it.town, r.town) + W.seatInch * fit;
        if (key < bestKey) { bestKey = key; best = it; }
      }
      if (best) { taken.add(best.id); matches.push(describe(best, r)); }
    }
    return { matches, ms: now() - t0 };
  }

  function metrics(result, requests) {
    const open = requests.filter(r => !r.status || r.status === 'open');
    const byId = new Map(open.map(r => [r.id, r]));
    const m = result.matches;
    const urgentTotal = open.filter(r => r.urgency === 3).length;
    const urgentFilled = m.filter(x => byId.get(x.requestId)?.urgency === 3).length;
    const totalMiles = m.reduce((s, x) => s + x.miles, 0);
    return {
      filled: m.length, open: open.length,
      urgentFilled, urgentTotal,
      avgMiles: m.length ? totalMiles / m.length : 0,
      totalMiles, ms: result.ms,
    };
  }

  // ---- Simulation ----
  function rng(seed) { // mulberry32
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
  const weighted = (r, pairs) => { let x = r() * pairs.reduce((s, p) => s + p[1], 0); for (const [v, w] of pairs) { if ((x -= w) <= 0) return v; } return pairs[pairs.length - 1][0]; };
  const INITIALS = 'ABCDEFGHJKLMNPRSTVW';

  function makeItem(r, idx, pendingShare = 0) {
    const type = weighted(r, [['Manual wheelchair', 30], ['Transport chair', 16], ['Rollator', 22], ['Walker', 18], ['Knee scooter', 7], ['Shower chair', 7]]);
    const seatWidth = isSeated(type) ? weighted(r, [[16, 2], [18, 5], [20, 2], [22, 1]]) : null;
    let weightLimit;
    if (isSeated(type)) weightLimit = seatWidth >= 22 ? 450 : seatWidth >= 20 ? 350 : weighted(r, [[250, 2], [300, 3]]);
    else if (type === 'Rollator') weightLimit = weighted(r, [[300, 5], [350, 2], [500, 1]]);
    else if (type === 'Walker') weightLimit = weighted(r, [[300, 4], [400, 1]]);
    else if (type === 'Knee scooter') weightLimit = 300;
    else weightLimit = weighted(r, [[300, 3], [400, 1]]);
    return {
      id: 'T-' + String(101 + idx),
      type, seatWidth, weightLimit,
      condition: weighted(r, [['Like new', 2], ['Good', 5], ['Fair', 2]]),
      town: pick(r, TOWN_NAMES),
      status: r() < pendingShare ? 'pending' : 'approved',
    };
  }

  function makeRequest(r, idx) {
    const need = weighted(r, [['chair', 46], ['walk', 40], ['knee', 7], ['shower', 7]]);
    let accepts, seatWidth = null;
    if (need === 'chair') {
      accepts = r() < 0.55 ? ['Manual wheelchair', 'Transport chair'] : ['Manual wheelchair'];
      seatWidth = weighted(r, [[15, 1], [16, 2], [17, 3], [18, 5], [19, 2], [20, 2], [21, 1], [22, 1]]);
    } else if (need === 'walk') {
      accepts = r() < 0.6 ? ['Rollator', 'Walker'] : (r() < 0.5 ? ['Rollator'] : ['Walker']);
    } else if (need === 'knee') accepts = ['Knee scooter'];
    else accepts = ['Shower chair'];
    const weight = Math.round(Math.min(420, Math.max(95, 175 + (r() + r() + r() - 1.5) * 110)) / 5) * 5;
    return {
      id: 'R-' + String(201 + idx),
      who: pick(r, INITIALS.split('')) + '.' + pick(r, INITIALS.split('')) + '.',
      accepts, seatWidth, weight,
      urgency: weighted(r, [[1, 60], [2, 28], [3, 12]]),
      waiting: Math.floor(r() * 40),
      town: pick(r, TOWN_NAMES),
      status: 'open',
    };
  }

  function generate(seed, nItems = 24, nRequests = 32, pendingShare = 0) {
    const r = rng(seed);
    const items = Array.from({ length: nItems }, (_, i) => makeItem(r, i, pendingShare));
    const requests = Array.from({ length: nRequests }, (_, i) => makeRequest(r, i));
    return { items, requests };
  }

  function experiment(runs = 200, seed0 = 2026, nItems = 24, nRequests = 32) {
    const agg = { runs, fcfs: { filled: 0, urgent: 0, urgentTotal: 0, miles: 0, ms: 0, open: 0 }, opt: { filled: 0, urgent: 0, urgentTotal: 0, miles: 0, ms: 0, open: 0 }, optMore: 0, ties: 0, fcfsMore: 0, perRun: [] };
    for (let k = 0; k < runs; k++) {
      const { items, requests } = generate(seed0 + k, nItems, nRequests);
      const a = metrics(fcfs(items, requests), requests);
      const b = metrics(optimize(items, requests), requests);
      for (const [key, m] of [['fcfs', a], ['opt', b]]) {
        agg[key].filled += m.filled; agg[key].urgent += m.urgentFilled; agg[key].urgentTotal += m.urgentTotal;
        agg[key].miles += m.avgMiles; agg[key].ms += m.ms; agg[key].open += m.open;
      }
      if (b.filled > a.filled) agg.optMore++; else if (b.filled === a.filled) agg.ties++; else agg.fcfsMore++;
      agg.perRun.push(b.filled - a.filled);
    }
    for (const key of ['fcfs', 'opt']) {
      const s = agg[key];
      s.meanFilled = s.filled / runs; s.meanOpen = s.open / runs;
      s.urgentRate = s.urgentTotal ? s.urgent / s.urgentTotal : 0;
      s.meanMiles = s.miles / runs; s.meanMs = s.ms / runs;
    }
    return agg;
  }

  function now() { return (typeof performance !== 'undefined' ? performance.now() : Date.now()); }

  return { TOWNS, TOWN_NAMES, TYPES, isSeated, W, SEAT_TOLERANCE, miles, feasible, pairCost, hungarian, optimize, fcfs, metrics, rng, generate, experiment };
})();
if (typeof module !== 'undefined') module.exports = Engine;
