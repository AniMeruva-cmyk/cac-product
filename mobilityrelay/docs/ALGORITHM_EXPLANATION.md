# How the MobilityRelay Matching Engine Works

All engine code is in `src/lib/engine/`. Every function there is a **pure function**: same input, same output, with no database, React or browser dependency. The only exception is the timing measurement it reports.

## 1. The problem in one paragraph

We have *m* approved, available equipment items and *n* verified, active requests. Each item can go to at most one request, and each request needs at most one item. Some pairs are impossible: wrong type, not enough weight capacity, or a seat width that doesn't fit. Among all valid ways to pair them, we want the one that **(1) fills the most requests, then (2) favors urgent and longer-waiting requests, then (3) keeps trips short and seat fit close.** This is the classic *assignment problem*.

## 2. Pipeline

```
records ──engine-adapter──▶ EngineItem[] / EngineRequest[]
        ──compatibility──▶ feasible[i][j]   (hard rules)
        ──cost──────────▶ cost[i][j]       (scoring)
        ──pad + mask────▶ square matrix, infeasible = 0, dummy = 0
        ──hungarian─────▶ rowToCol           (global optimum)
        ──interpret─────▶ MatchRecord[], unmatched, unused
        ──explain───────▶ checks, cost terms, rationale, impact
```

## 3. Components

### 3.1 `engine-adapter.ts` (in `src/lib/domain`): what is matchable

- **Purpose:** the single place that decides what may enter the optimizer.
- **Inputs:** stored `Equipment`, `RecipientRequest`, vetoes, and the current time.
- **Outputs:** an `EngineItem` with `eligible = inspection === 'approved' && availability === 'available'`; an `EngineRequest` with `open = status === 'active' && verification === 'verified'` and `waitingDays` computed from `submittedAt`.
- **Design decision:** eligibility is computed in one function, so pending, rejected, reserved, handed-off, unavailable and withdrawn items cannot leak in.
- **Tests:** `workflow.test.ts` checks that pending, withdrawn and unverified records never appear in proposals.

### 3.2 `compatibility.ts`: hard constraints

- **Purpose:** decide whether a pair is allowed, and say why or why not.
- **Rules:** eligible item; open request; accepted type; `weightLimit ≥ weight`; for seated types, both seat widths known and `|diff| ≤ 1`; not vetoed by a coordinator.
- **Outputs:** `isCompatible()` returns a boolean (fast path). `checkCompatibility()` returns every check with a pass/fail result and a human-readable detail.
- **Edge cases:** weight exactly at the limit is allowed; a seat exactly 1 inch off is allowed; a missing seat width on a seated type is rejected; seat width is ignored for non-seated types.
- **Complexity:** O(k), where k is the number of accepted types (at most 6).
- **Tests:** 12 boundary tests in `engine.test.ts`. A test in `legacy-parity.test.ts` checks it equals the prototype's `feasible()` on 14,400 pairs.

### 3.3 Cost function (`costBreakdown` in `allocate.ts`)

```
cost = −(F + 120·urgency + 2·daysWaiting) + 1·miles + 4·|seatDiff|
```

- `F` is the fill reward (100,000 by default). Lower cost is better.
- The expression is evaluated in the same floating-point order as the prototype, so results are bit-identical.
- The function also returns each term separately, so the UI can show *why* a pair scored as it did.

### 3.4 `hungarian.ts`: the solver

- **Purpose:** find the permutation `p` minimizing `Σ a[i][p(i)]` for a square n×n matrix.
- **Method:** Kuhn–Munkres with dual potentials `u`, `v`. It adds one row at a time and grows a shortest augmenting path over *reduced costs* `a[i][j] − u[i] − v[j]`, which stay non-negative. After each step it updates the potentials by the minimum slack and flips the path. When every row has been added, the matching is optimal. The reason is linear-programming duality: the potentials prove that no cheaper assignment exists.
- **Complexity:** O(n³) time, O(n) extra space.
- **Edge cases:** empty matrix → `[]`; non-square or non-finite input throws.
- **Tests:** matches brute force on 700 random matrices (`hungarian.test.ts`); output is identical to the prototype's solver on 300 random real-valued matrices (`legacy-parity.test.ts`).

### 3.5 `optimize()` in `allocate.ts`: building and interpreting the matrix

1. **Select the pool:** eligible items as rows, open requests as columns. In v2, sort both by id so the result never depends on load order.
2. **Validity masking:** compute `feasible[i][j]` once.
3. **Cost matrix:** `cost[i][j]` for feasible cells and `0` for infeasible ones.
4. **Dummy assignments:** pad to `N = max(m, n)` with zero-cost rows or columns. A request paired with a dummy is unmatched; an item paired with a dummy is unused.
5. **Solve** with `hungarian()`.
6. **Interpret:** keep only pairs that are real *and* feasible. The rest become `unmatchedRequestIds` and `unusedItemIds`.

**Why zero for infeasible cells works.** Every feasible cell is strongly negative (about −100,000), so the solver always prefers a real match to leaving something unmatched. An infeasible cell costs the same as "no match" and is discarded during interpretation, so it can never become a proposal.

**Fill-reward dominance (v2 change).** Let `S` be any pair's secondary score (everything except `F`), with `maxAbs = max|S|` over feasible pairs, and let `k ≤ m* = min(m, n)` be the number of fills. Then an assignment's cost is `−F·k + ΣS`, where `|ΣS| ≤ m*·maxAbs`. Going from k to k+1 fills always lowers the cost if `F > 2·m*·maxAbs`. v2 sets `F = max(100000, ⌈2·m*·maxAbs⌉ + 1)`. For the published experiment, 100,000 already satisfies the bound, so v2 and legacy give identical numbers (tested).

`engine.test.ts` shows why the change matters: with a policy that only weighs distance (`F = 0`), legacy mode leaves requests unfilled, while v2 still maximizes fills on all 300 random problems.

- **Complexity:** O(m·n) to build the matrix plus O(N³) to solve.
- **Edge cases:** empty pools; more items than requests or the reverse; nothing compatible (0 matches); vetoed pairs; unknown region without coordinates (throws in v2; legacy returns 0 miles as the original did).
- **Tests:** `engine.test.ts` checks lexicographic optimality against exhaustive search of every partial matching on 400 random problems, determinism, input-order independence, hard-constraint compliance and uniqueness on 1,000 scenarios, never fewer fills than FCFS on 500 scenarios, and a 150×200 performance check.

### 3.6 `firstComeFirstServed()`: the baseline

Requests are served in arrival order (most days waiting first, ties by id). Each takes the free compatible item minimizing `miles + 4·seatDiff`. This is greedy and never looks ahead. It is a **strong** baseline because it already uses distance and fit.

### 3.7 `metrics.ts`

For a result, it computes: filled, unmatched, allocation rate, urgent filled and rate, total and average miles, **compliance** (the share of matches passing every hard rule; always 100%), and **uniqueness** (no item or request used twice).

### 3.8 `explain.ts`: explanations and the Assignment Impact Explorer

- `explainMatch()` returns the checks, the cost terms, the other requests that could have used the item, the other items that could have served the request, and plain-language rationale.
- `explainUnmatched()` gives one of two reasons: either *no compatible item exists* (with near misses and what failed), or *every compatible item went to someone else* (and who).
- `evaluateOverride(item, request)` is the **Impact Explorer**. It fixes the manual pair, removes both from the pool, re-optimizes everyone else, and compares the result with the unconstrained optimum. It reports the change in requests helped, urgent coverage, unmatched count and average distance, and lists the people who would lose their match. It flags anyone for whom the overridden item was their **only** compatible option.
- `diffAssignments()` powers the What-if simulator and the Compare page.

### 3.9 `simulate.ts`, `experiment.ts`, `benchmark.ts`

- **PRNG:** mulberry32, identical to the prototype.
- **Generator:** `generateScenario(seed, cfg)` with defaults reproduces the prototype's `generate()` draw for draw (tested on 300 seeds with pending items). Urgency mix and "compact" spread change only the distributions. "Wide" spread adds coordinate jitter from a separate random stream, so the main draws are unchanged.
- **Experiment:** per-scenario rows, means, medians, standard deviations, min and max, and wins/ties/losses. Pooled urgent rate and mean of per-scenario average miles are computed exactly as in the prototype.
- **Benchmark:** real timings of `optimize()`.

## 4. Measured performance

`npm run experiment` on the build machine (Intel Xeon 2.8 GHz, 2 vCPU, Node 22), median of 5 seeded runs:

| Items × requests | Matrix | Median |
| --- | --- | --- |
| 10 × 15 | 15 | 0.16 ms |
| 25 × 35 | 35 | 1.01 ms |
| 50 × 70 | 70 | 4.01 ms |
| 100 × 140 | 140 | 11.8 ms |
| 200 × 280 | 280 | 54.8 ms |
| 300 × 400 | 400 | 145 ms |

The Evidence lab's **Run benchmark** button measures the same thing on the viewer's own device. Web Workers were not needed: the 200-scenario experiment completes in well under a second and is processed in chunks so the page stays responsive.

## 5. Fairness: what the weights mean

- One urgency level is worth **120**, which equals **60 days** of waiting (2 per day). A routine request that has waited more than 120 days outranks a fresh urgent one.
- One mile is worth **¼ inch** of seat-fit difference.
- These numbers are **policy choices**, not facts. An optimal assignment is optimal *with respect to these weights*. That does not make it objectively fair or medically appropriate.
- The optimizer can make one person wait longer so that more people are served overall. The Impact Explorer makes that trade-off visible, and coordinators can override it with a recorded reason.

## 6. Things you should be able to explain (student checklist)

1. Why a greedy "first come" rule can fill fewer requests: walk through the six-person example on the Compare page.
2. What the four hard constraints are, and why they are filters rather than costs.
3. Why the 100,000 term makes "fill more requests" the first priority, and the inequality that v2 uses to guarantee it.
4. What padding with dummy rows or columns does.
5. Roughly how the Hungarian algorithm works (potentials, augmenting paths) and why it is O(n³).
6. How the brute-force tests prove the solver correct on small problems.
7. What the Impact Explorer computes, and why it matters for fairness.
8. Why the README numbers reproduce exactly (seeded PRNG plus identical generator).

## Optimization priorities (explicit)

The objective is **lexicographic**, in this order:

1. **Never violate a hard rule.** Incompatible pairs are not in the problem at all. Weights cannot change this.
2. **Maximize the number of people matched.** Enforced exactly by a fill reward larger than twice the largest possible sum of the remaining terms, so no combination of urgency, waiting or distance can outweigh one extra match.
3. **Among plans that match equally many people, minimize the weighted cost:** urgency (×120 per level) and waiting (×2 per day) lower the cost; distance (×1 per mile) and seat-width difference (×4 per inch) raise it; unmet soft preferences (+15 each) raise it; a near deadline lowers it (−10 per day under 14).

Steps 2 and 3 mean urgency is a **weighted preference**, not a strict priority: an urgent request can stay unmatched if serving it would leave two other people without equipment. The policy page (`/demo/policy`) shows this on real numbers, and the explanation for each unmatched request says whether nothing fits or compatible items went to others.

## Unknown measurements

A stated requirement is checked only against a recorded measurement. If the item's measurement is unknown, the requirement **fails** (the engine never recommends what it cannot show is compatible). Rollator brakes are tri-state: pass, fail, not recorded; only an explicit pass from an inspection checklist allows matching. The database applies the same rules at approval (`supabase/migrations/0004_safety.sql`).

## Distance

- **Default.** Straight-line (haversine) miles between pickup coordinates (or town centres) and the request's town. Every explanation and run summary labels them "straight-line estimate".
- **Road distances (optional, `src/lib/routing`).**
  - Any OSRM-compatible routing server can be configured with `NEXT_PUBLIC_ROUTING_URL`.
  - Before a hosted matching run, road distances for all eligible item × open request pairs are fetched in batches into a cache. The engine reads them through `opts.distance`, so the solver stays synchronous and deterministic for a given cache.
  - Pairs the service could not route fall back to labelled estimates, and the run banner states the mix. Causes: an error, a timeout (8 s), or no route.
  - A road distance shorter than the straight line (beyond 5% / 0.1 mi for snapping) is physically impossible. It is discarded as misleading.
- **Licensing.**
  - OSRM is BSD-2 licensed; road data © OpenStreetMap contributors (ODbL), and attribution must be shown.
  - The OSRM project's public demo server is not for production use and has no availability guarantee, so it is never the default. Use a self-hosted server or a licensed provider with an OSRM-compatible Table API.
- **Travel-limit policy.**
  - With road distances, the client enforces the recipient's travel limit on the **road** distance, the stricter of the two, since road ≥ straight line (`tests/unit/routing.test.ts`).
  - The database re-checks the limit at approval on the straight-line distance. That check is the lower bound, so it never accepts a pair the client would accept but reality wouldn't.
  - Either way it is an estimate, not a guarantee of accessible transportation.

## Explanations (what a coordinator sees for each proposal)

1. **Hard requirements,** each pass or fail with its detail. They are re-checked against current data, and again by the database at approval.
2. **Not checked:** requirements the request did not state, or measurements the item lacks (`uncheckedRequirements`). These are not failures, but open questions.
3. **Why this pairing:** priority terms; other requests that could use this item and whether they were helped; other items that could serve this request.
4. **Secondary preferences:** the cost breakdown, explicitly secondary to helping the most people.
5. **What a person confirms before handoff:** fit with the person, unchecked points, brake test (rollators), weight-limit label, pickup or delivery. MobilityRelay does not assess medical suitability.

## Independent verification (`tests/unit/engine-verification.test.ts`)

- **Brute-force agreement.** A separately written brute-force optimizer (it enumerates every assignment) agrees with the solver on fills and secondary cost for 600 random problems. The problems use every v3 attribute, unknown measurements, travel limits and ineligible records.
- **Policies.** The same agreement holds under 5 different policies on 250 problems. The number of people helped is identical across policies; only who is helped changes.
- **Overrides.** The override plan equals the brute-force best plan that contains the forced pair (150 cases).
- **Edge cases.**
  - Ties are broken stably, independent of input order.
  - Repeated runs give byte-identical output.
  - With scarcity, one item goes to the highest-priority request.
  - With no eligible items, nothing is matched and everything is reported.
- **The reference has teeth.** It flags first-come as suboptimal on more than 20 of 300 problems.
- **Double booking** is impossible in the database (`hardening.test.ts`).

## Scaling (`npx tsx scripts/benchmark-scaling.ts`, synthetic data, cloud build machine, median of 3)

| Items × requests | Median |
|---|---|
| 50 × 70 | 7 ms |
| 100 × 140 | 8 ms |
| 200 × 280 | 43 ms |
| 300 × 400 | 113 ms |
| 500 × 700 | 418 ms |
| 800 × 1000 | 994 ms |
| 1000 × 1400 | 3,133 ms |

**Practical limit:**

- Up to about 800 × 1000 runs in about a second in the browser, which covers a single organization's queue.
- Above about 1,000 open requests, run matching per region or move the solve to a server worker. The cost is O(n³) in the larger pool.

The historical README benchmark (section 4) is unchanged and still reproduces.
