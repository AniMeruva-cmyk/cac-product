# Existing System Audit (Phase 0)

Audit date: 25 October 2026. Audited commit: `cdaa5da` on `main` of `AniMeruva-cmyk/cac-product`.

## 1. What was in the repository

| Path | Size | Contents |
| --- | --- | --- |
| `README.md` (root) | small | Repository readme |
| `cac-product.zip` | — | Zipped copy of the project folder (not inspected separately; the folder itself was audited) |
| `cac-product/README.md` | 3.4 KB | Product description, algorithm, published results, run and test instructions |
| `cac-product/index.html` | 58 KB | The entire application: CSS, markup, the matching engine and the UI script in one file |
| `cac-product/tests/engine.test.html` | 14.7 KB | Browser test page: a copy of the engine plus 10 checks |

There was no build system, package manager, server or database.

## 2. The matching algorithm (exact implementation)

The engine is an IIFE named `Engine` that appears **identically** in `index.html` and `tests/engine.test.html`. This was verified by SHA-256 hash of the engine block (`b273b8a0…91c1`, 10,660 characters). A verbatim copy is now at `legacy/engine.js`.

- **Feasibility (`feasible`)**: item `status === 'approved'`; request open; item type in `req.accepts`; `item.weightLimit >= req.weight`; for seated types (`Manual wheelchair`, `Transport chair`) both seat widths present and differing by ≤ 1 inch.
- **Cost (`pairCost`)**: `-(100000 + 120·urgency + 2·waiting) + 1·miles + 4·|seatDiff|`, with miles the haversine distance between town centroids.
- **Solver (`hungarian`)**: Kuhn–Munkres with dual potentials, O(n³), square matrix, minimization.
- **`optimize`**: approved items × open requests, padded to square with 0, infeasible cells set to 0, results filtered to feasible pairs.
- **Baseline (`fcfs`)**: requests sorted by `waiting` descending (ties by id), each takes the feasible free item minimizing `miles + 4·seatDiff`.
- **Simulation**: `mulberry32` PRNG; `generate(seed, nItems, nRequests, pendingShare)`; `experiment(runs, seed0, nItems, nRequests)`.

## 3. Existing UI functionality and state

- Landing "hero board": five items and six requests, toggling FCFS and optimized.
- Coordinator console: approve, reject or withdraw items, remove requests, add items and requests (dialogs), confirm handoff, handoff log, map of travel, side-by-side metrics.
- Evidence section: configurable experiment (runs, items, requests, seed).
- **State** lived in `localStorage` under `mr-state-v2` (items, requests, log, counters); the theme was under `mr-theme`.

## 4. Baseline test results (actually executed)

The original browser test page was run headless with Node via `legacy/run-legacy-tests.cjs`. The check bodies were copied unchanged; only DOM output was replaced with `console.log`.

```
PASS Hungarian solver matches brute force on 300 random matrices (0 mismatches)
PASS No match breaks a hard constraint (approved, type, weight, seat width) (0 violations)
PASS No item or request is used twice (0 duplicates)
PASS Item pending inspection is never matched
PASS Approved item is matched once inspected
PASS Optimizer fills at least as many requests as first-come in 300 scenarios (0 worse)
PASS Seat width within 1 inch is allowed
PASS Seat width 2 inches off is rejected
PASS Weight over the limit is rejected
PASS Same seed gives the same scenario
10 passed, 0 failed
```

README experiment reproduction (200 scenarios, 24 items, 32 requests, seeds 2026–2225): FCFS 20.60 vs optimized 21.05 filled; urgent 64.8% vs 91.8%; miles 13.5 vs 12.2; 77 better, 123 tied, 0 worse. **This exactly matches the README.**

## 5. Limitations, bugs and technical debt found

| # | Finding | Severity | Resolution in the new version |
| --- | --- | --- | --- |
| 1 | The fixed fill reward (100,000) guarantees "fill the most requests first" only while the secondary terms stay small. With very large pools or very long waits (waiting days are unbounded), the solver could trade a fill for priority. | Medium (latent; does not affect published results) | v2 computes a provably dominant fill reward per problem (never below 100,000). Legacy mode keeps the original. Covered by a test. |
| 2 | `miles()` silently returns 0 for an unknown town, so a typo would look like a zero-mile trip. | Medium | v2 throws on an unknown region with no coordinates. Input is validated against the region list. |
| 3 | Results depended on input order when costs tie. | Low | v2 sorts items and requests by id first. Tested with shuffled input. |
| 4 | "Confirm handoff" jumped straight to delivered: no approval, reservation, expiry or cancellation states. | High (workflow) | Full handoff state machine with audit trail. |
| 5 | No history of inspections or status changes; rejected items disappeared from view. | Medium | Inspections table, audit trail and per-record history. |
| 6 | `waiting` was a static number; new requests always had 0 and never aged. | Medium | Waiting days are computed from `submittedAt`. |
| 7 | Requests were not verified; any added request was immediately matchable. | Medium | Verification status; only verified, active requests are matched. |
| 8 | The engine was duplicated in two files, so tests could drift from the app. | Medium | One TypeScript module used everywhere; the legacy copy is used only for parity tests. |
| 9 | Single 58 KB file mixing styling, data, UI and algorithm. | Debt | Separate layers (see TECHNICAL_ARCHITECTURE.md). |
| 10 | All state in localStorage; no multi-user, authorization or server validation. | High for production | Demo store plus a Supabase workspace with RLS and server-side functions. |
| 11 | Hero comparison used `heroRes` computed once; fine, but it was not reused by any test. | Low | The six-person example is now tested (FCFS 4 of 6, optimized 5 of 6). |

## 6. Code that must be preserved

- The engine semantics, weights, the 1-inch threshold and the experiment generator are preserved exactly (legacy mode, parity tests over 400 seeds).
- The README's published experiment is reproduced exactly in the Evidence lab and in `npm run experiment`.
- The original files in `cac-product/` are not modified.

## 7. Secrets, credentials, broken references, hardcoded assumptions

- **Secrets:** none found. There were no keys, tokens or credentials.
- **External references:** Google Fonts (Atkinson Hyperlegible) only. If fonts are blocked, the app falls back to system fonts.
- **Hardcoded assumptions:** 12 Charlotte-area towns; straight-line distance; three urgency levels; seat tolerance of 1 inch; transport chairs treated as seated.
- **Broken references:** none found.
