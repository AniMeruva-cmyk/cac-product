# Test Report

Phase 1 executed on 25 October 2026; phase 2 (production platform) re-run on 26 October 2026, ~1:45 am (America/New_York), in the build environment: Linux, Node 22.23, Intel Xeon 2.8 GHz with 2 vCPU, Chromium from Playwright 1.63. Every result below comes from an actual run. Re-run them with the commands shown.

## 27 Oct 2026, branch `release-candidate` (not deployed)

Build environment: Linux, Node 22.23, 2 vCPU, Playwright 1.63 Chromium. Every number here comes from a run on this date.

### Core suites

| Check | Command | Result |
| --- | --- | --- |
| TypeScript | `npm run typecheck` | Pass |
| ESLint | `npm run lint` | Pass, 0 warnings |
| Unit + integration + security (PGlite, migrations 0001–0010) | `npm test` | **212 / 212** (18 files) |
| Original prototype tests | `npm run test:legacy` | **10 / 10** |
| README experiment | `npm run experiment` | **Exact match:** 20.60 / 21.05 filled; 64.8% / 91.8% urgent; 13.5 / 12.2 mi; 77 / 123 / 0 |
| Production build | `npm run build` | Pass |
| End-to-end + axe (Chromium desktop + mobile) | `npm run test:e2e` | **74 / 74** |
| Dependencies | `npm audit` | **0 findings** |

### Against real Supabase servers (local stack; not hosted)

See `STAGING.md`.

| Check | Command | Result |
| --- | --- | --- |
| Auth, Storage, RLS, rate limiter, MFA, organization workflow | `npm run test:stack` (fresh 0001–0010 database) | **48 passed**, 5 skipped by design (upgrade phases; routing contract without `ROUTING_URL`) |
| Upgrade from a populated 0004 database, backup, restore | `scripts/local-stack/upgrade-test.sh` | Pass. The dump restores with the same row counts. |
| Rollback 0010 → 0005, then forward | `scripts/local-stack/rollback-test.sh` | Pass. The public schema, storage policies, bucket and function privileges are identical to a fresh 0004 database. |
| Browser journeys + axe on signed-in pages (app built against the stack) | `playwright -c playwright.hosted.config.ts` | **8 / 8** |
| App health against the stack | `GET /api/health` | `status: ok`, rate limiter `functioning: true` |
| Shared limit through the app | 22 searches in one minute | 19 × 200, then 429. The counter is in PostgreSQL. Without trusted proxy headers, all clients share one key. |
| AI route without a key | `POST /api/ai/search` | Parser answer (`source: parser`) |

### Lighthouse 12

Mobile emulation, local production build, one run per page. Scores vary by a few points between runs on this machine.

| Page | Performance | Accessibility | Best Practices | TBT | LCP |
| --- | --- | --- | --- | --- | --- |
| `/` | 93 | 100 | 100 | 50 ms | 3.1 s |
| `/find` | 94 | 100 | 100 | 172 ms | 2.5 s |
| `/donate` | 99 | 100 | 100 | 55 ms | 2.0 s |
| `/help` | 97 | 100 | 100 | 63 ms | 2.6 s |
| `/login` | 99 | 100 | 100 | 111 ms | 1.5 s |
| `/demo/showcase` | 83 | 100 | 100 | 262 ms | 3.9 s |
| `/demo/dashboard` | 79 | 100 | 100 | 387 ms | 3.8 s |
| `/demo/matching` | 83 | 100 | 100 | 286 ms | 3.8 s |
| `/demo/policy` | 82 | 100 | 100 | 324 ms | 3.7 s |

The demo workspace stays below 90. Its content renders only after the in-browser demo data loads (`ISSUE_INVENTORY.md` #53).

### Not run

- **Firefox and WebKit.** Playwright's browser download is refused by the network policy, from this environment and from the linked computer.
- **Hosted Supabase staging and Vercel preview.** They don't exist yet; `STAGING.md` part B gives the steps.
- **Real map tiles and a real routing service.** The hosts are unreachable from here.
- **Manual screen-reader testing.** `ACCESSIBILITY_TEST_PLAN.md`.
- **Usability sessions.**
- **External security review.**

## 26 Oct 2026, branch `pilot-readiness` (not deployed)

Run in the build environment (Linux, Node 22.23, 2 vCPU, Playwright Chromium). Every number below comes from an actual run.

| Check | Command | Result |
| --- | --- | --- |
| TypeScript (strict) | `npm run typecheck` | **Pass**, 0 errors |
| ESLint (Next 16 flat config) | `npm run lint` | **Pass**, 0 warnings |
| Unit + integration + security (Vitest 5) | `npm test` | **189 / 189 passed** (17 files, migrations 0001–0009 on embedded PostgreSQL) |
| Original prototype tests | `npm run test:legacy` | **10 / 10 passed** |
| End-to-end + axe (Playwright, desktop + mobile Chromium) | `npm run test:e2e` | **64 / 64 passed** (34 pages scanned for WCAG 2.2 A/AA serious or critical issues: none) |
| README experiment | `npm run experiment` | **Exact match** (20.60 / 21.05; 64.8% / 91.8%; 13.5 / 12.2 mi; 77 / 123 / 0) |
| Dependency audit | `npm audit` | **0 findings** |

Lighthouse 12 (mobile emulation, local production build, one run per page; scores vary by a few points between runs on this 2-vCPU machine):

| Page | Performance | Accessibility | Best Practices |
| --- | --- | --- | --- |
| `/` | 93 | 100 | 100 |
| `/find` | 93 | 100 | 100 |
| `/donate` | 92 | 100 | 100 |
| `/login` | 91 | 100 | 100 |
| `/demo/showcase` | 76–84 | 100 | 100 |
| `/demo/matching` | 78–83 | 100 | 100 |
| `/demo/policy` | 72–81 | 100 | 100 |

Changes that moved these numbers: fonts are self-hosted (no Google Fonts requests; CSP `style-src`/`font-src` are `'self'` only); Zod runs in jitless mode so it never probes `new Function()` against the CSP; a favicon was added; the homepage experiment is computed only when its section nears the viewport.

**Not run on this branch:** Firefox and WebKit (the browser download failed in the build environment); manual screen-reader and keyboard testing (see `ACCESSIBILITY_TEST_PLAN.md`); hosted Supabase auth flows (signup, confirmation, reset, deletion); usability sessions with real people; an external security review. The demo pages' lower performance comes from computing the matching on the device; it is measured, not hidden.

## Summary (release A, still the deployed version)

| Check | Command | Result |
| --- | --- | --- |
| TypeScript (strict) | `npm run typecheck` | **Pass**, 0 errors |
| ESLint (next/core-web-vitals + typescript) | `npm run lint` | **Pass**, 0 errors, 0 warnings |
| Unit + integration + security (Vitest) | `npm test` | **143 / 143 passed** (9 files) |
| Original prototype tests (unchanged checks, Node runner) | `npm run test:legacy` | **10 / 10 passed** |
| Production build | `npm run build` | **Pass**: 56 routes; static except `/api/health`, `/api/ai/listing`, `/api/ai/search` |
| End-to-end + accessibility (Playwright, desktop + mobile) | `npm run test:e2e` | **54 / 54 passed** |
| README experiment reproduction | `npm run experiment` | **Exact match** (see below) |

## 26 Oct 2026, ~7:20 am ET (release A)

Actual runs in the build environment (Chromium only):

- `npm run typecheck`, `npm run lint`: pass, 0 warnings.
- Vitest: 143 / 143 (9 files). New: `tests/integration/safety.test.ts` (11, direct-RPC attempts to approve unsafe pairs against migrations 0001–0004 in embedded PostgreSQL), tri-state rollator brakes, inspection checklist rules in the demo store, assisted request with consent.
- Legacy prototype tests: 10 / 10. README experiment still reproduces exactly (77 / 123 / 0).
- Playwright: 54 / 54, including axe scans (zero serious/critical) on 27 pages, mobile overflow on 15 pages, text-size/contrast/language preferences persisting across reload, 18 px body text and ≥48 px primary buttons, guided showcase scenes, Assignment Explorer failing-rule reasons, policy dashboard, help page.
- Live database: migration 0004 applied in the Supabase SQL editor (content verified by SHA-256 against the repository file before running).

Not done: Firefox/WebKit runs, Lighthouse measurements, manual screen-reader testing, usability sessions with older adults, live end-to-end account flows (no confirmed test account yet).

## Phase 2 additions

**`tests/unit/engine-v3.test.ts` (13):** stated measurements are hard requirements and unknown measurements fail them; seat depth ±2 in; doorway vs overall width; folding; handle-height range; rollators with unchecked brakes are never matched; travel limits are hard unless the item can be delivered; routed-distance provider is used and estimates are flagged; preferences change the choice but never block a match; deadlines raise priority; over 500 random scenarios the optimizer serves at least as many people as nearest-greedy and first-come; with no new fields, results equal the original.

**`tests/integration/platform.test.ts` (22, embedded PostgreSQL with an auth stub):** organization registration (max 3) and verification by platform administrators only; full donor journey (submit to a verified org only, edit/withdraw only while pending); public listings show approximate coordinates (35.22, −80.86 for an exact 35.2271, −80.8431) and never donor id or pickup address; search filters; requester isolation (users cannot read each other's requests); verify → record run → approve → notifications to donor and requester; double booking blocked; reserve, hand off, complete; message privacy and rate limit; notification privacy; public stats; photo paths must be inside the user's folder; input validation; organization settings require admin and range-check weights; account deletion unlinks and cleans up.

**`tests/e2e/platform.spec.ts` (10):** the demo makes **no network request to Supabase** while running matching, the donor view and the showcase; demo landing offers every role and reset; demo donor journey shows the next step; showcase animation completes; showcase brute-force check reports 100 of 100; old URLs redirect to `/demo/*`; live pages show the "not configured" notice instead of fake data when Supabase is absent; content pages render; AI routes validate input and fall back to the local parser without a key; CSP and security headers are present.

**Accessibility:** the axe scan now covers 25 pages, including `/demo`, `/demo/showcase`, `/demo/donor`, `/demo/recipient`, `/demo/map`, `/find`, `/organizations`, `/donate`, `/signup`, `/account` and `/org/register`: zero serious or critical violations. Mobile overflow check covers 15 pages.

**Not yet verified for phase 2:** accounts, email confirmation, photo upload, notifications and the org workspace against the hosted Supabase project (not created at the time of this run); Claude responses with a real API key (the parser fallback is tested); map tiles (the test environment cannot reach the tile server; the offline fallback was verified by screenshot).

## Unit tests (`tests/unit`)

**`hungarian.test.ts` (7):** empty and 1×1 input; a known 3×3 optimum; output is always a permutation (50 random sizes up to 9); **matches brute force on 500 random integer matrices up to 7×7**; matches brute force on 200 matrices shaped like MobilityRelay costs (large negatives plus zero padding); rejects non-square and non-finite input.

**`legacy-parity.test.ts` (7):**

- The generator reproduces the prototype draw for draw (300 seeds, with pending items).
- The PRNG matches over 1,000 draws.
- Solver output is identical on 300 random matrices.
- Compatibility equals `feasible()` on 14,400 pairs.
- `optimize()` and FCFS produce **exactly the same matches and miles** as the prototype on **400 seeds**.
- The README experiment is reproduced exactly: legacy mode reproduces it, and v2 gives the same headline numbers.

**`engine.test.ts` (37):**

- Compatibility boundaries: weight at the limit, seat ±1 inch allowed, ±2 inches rejected, missing seat widths, non-seated types, vetoes, and naming every failing check.
- The cost formula.
- Edge cases: empty, imbalanced, no compatible pairs, ineligible items and closed requests excluded.
- The "only fit" case where FCFS loses a match.
- **Lexicographic optimality vs. exhaustive search on 400 random problems.**
- The v2 adaptive fill reward keeps fills maximal when weights would break legacy (and legacy demonstrably fails there).
- Determinism, and input-order independence (shuffled input).
- Compliance and uniqueness on 1,000 scenarios × 2 methods; never fewer fills than FCFS on 500 scenarios; vetoes; coordinate distance; unknown region throws; 150×200 performance.
- Explanations, unmatched reasons, and the Impact Explorer: it detects that a manual override takes the *only* compatible item from an urgent request, refuses invalid overrides, and shows a neutral override as no change.
- Experiment reproducibility and options.

## Integration tests (`tests/integration`)

**`workflow.test.ts` (27), against the real demo store with in-memory storage:**

- Seed requirements: 48 items, 50 requests, 6 types, pending items, completed handoffs, 3 urgency levels.
- The seed is deterministic, contains a case where the optimizer beats FCFS, and has requests nothing can fill.
- New equipment is pending and never matched; approval and rejection (rejection needs a reason); spec edits force re-inspection; validation; withdrawn equipment is never matched or edited.
- Privacy validation rejects full names, emails and medical terms. Unverified requests are not matched until verified. Cancel and reopen work.
- The full **approve → reserve → hand off → complete** workflow, with history, inventory and request updates, and the audit trail.
- Held items are excluded from new runs; **skipped transitions are rejected**; **double booking is prevented**.
- Stale proposals and proposals from older runs are refused. Rejection becomes a veto, and undo works.
- Cancel releases holds; **reservations expire** and release; a completed handoff can't be cancelled; an override breaking a hard rule is refused.
- **Persistence across a simulated refresh.** A second tab cannot double-book. Reset restores the seed. Corrupted storage recovers.
- Dashboard metrics are computed from data; the outdated-run flag works.

**`database.test.ts` (12), against the real Supabase migrations running in embedded PostgreSQL (PGlite) with a stand-in `auth` schema:**

- Anonymous users can read nothing.
- **Members cannot INSERT or UPDATE tables directly**; payloads cannot self-approve equipment.
- **Tenant isolation**: user B sees none of org A's data, cannot call commands on org A, and the reverse.
- Clients cannot call the bootstrap function; coordinators cannot add members and admins can.
- CHECK constraints and validation for ranges, the seat rule, regions, full names, medical notes and phone numbers.
- Full workflow in SQL, including history and audit; a forged run cannot double-book; skipped states are rejected.
- **The server re-validates compatibility for forged proposals.**
- The partial unique index blocks two active handoffs for one item even with direct inserts.
- Expiry releases the item and closes the reservation.
- Vetoes block approval.

## Security tests (`tests/security/secrets.test.ts`, 4)

- Application code reads only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- There are no JWT, Stripe, GitHub or private-key-looking strings in `src/`, `supabase/`, `docs/` or `.env.example`.
- Real `.env` files are git-ignored.
- **The built client bundle (`.next/static`) contains no `service_role` key, JWTs or private keys.**

## End-to-end tests (`tests/e2e`, Playwright)

Desktop, 1440×1000:

1. The landing page loads; the live preview toggles 4 of 6 → 5 of 6; the README experiment computes in the browser (21.05); the CTA opens the demo.
2. The demo opens with the fictional organization; the dashboard shows 26 of 40 vs. 29 of 40.
3. Equipment added through the form starts pending, is approved from the detail dialog, and **persists after a page reload**.
4. Form validation rejects a full name and an out-of-range weight; a valid request is created.
5. **Matching runs** (29 proposals for 40 requests; FCFS 26). A proposal's hard requirements, rationale and Impact Explorer are shown. **Approve → Reserve → Hand off → Complete** is driven through the Handoffs UI, and the audit trail shows each step.
6. The Impact Explorer compares a manual override with the optimized plan.
7. Compare page: identical input for both methods, on current data (26 / 29) and the six-person example (4 / 5).
8. Evidence lab: **Reproduce** shows 4/4 matches with the published numbers; a 200-scenario run completes; CSV download works.
9. **Reset demo** removes added data.
10. The guided demo ticks steps only when the real actions happen.
11–21. **axe-core WCAG 2.0/2.1/2.2 A and AA scan: zero serious or critical violations** on `/`, `/dashboard`, `/inventory`, `/requests`, `/matching`, `/compare`, `/evidence`, `/handoffs`, `/audit`, `/methodology` and `/login`.

Mobile (Pixel 7 emulation):

22. The navigation drawer works, and **there is no horizontal overflow** on 8 main pages.

## README experiment (published vs. reproduced)

| Average per scenario | Published FCFS | Published MR | Reproduced FCFS | Reproduced MR |
| --- | --- | --- | --- | --- |
| Requests filled (of 32) | 20.60 | 21.05 | 20.60 | 21.05 |
| Urgent requests filled | 64.8% | 91.8% | 64.8% | 91.8% |
| Miles per match | 13.5 | 12.2 | 13.5 | 12.2 |
| More / tied / fewer | — | 77 / 123 / 0 | — | 77 / 123 / 0 |

Identical in legacy and v2 mode. The per-scenario difference has a mean of 0.45, a median of 0, an SD of 0.63 and a range of 0 to 3.

## Measured solver performance (Node 22, median of 5)

10×15: 0.16 ms · 25×35: 1.0 ms · 50×70: 4.0 ms · 100×140: 11.8 ms · 200×280: 54.8 ms · 300×400: 145 ms.

## Not tested / known gaps

- The Supabase store (`src/lib/data/supabase-store.ts`) has not been exercised against a live Supabase project in automated tests. The SQL it calls is tested in PGlite, and the TypeScript compiles. **Verify it manually after configuring Supabase** (DEPLOYMENT.md §3).
- No cross-browser runs beyond Chromium.
- Accessibility was verified by automated axe scans and keyboard-navigable components. No manual screen-reader session was performed.
- Google Fonts was blocked in the test environment, so screenshots and tests used fallback fonts.

## Deployment status

**Live demo: https://mobilityrelay.vercel.app** (Vercel, Demo Mode, deployed with `vercel --prod` on 25 Oct 2026 at ~9:50 pm ET). Verified the same evening in a real browser:

- `/api/health` returns `{"ok":true,"app":"mobilityrelay","hostedWorkspaceConfigured":false}`.
- All 11 pages return 200, and an unknown path returns 404.
- Security headers are present (`X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`).
- On the landing page, the preview shows 4 of 6 for first-come, and the README experiment computes to 21.05 in the browser.
- Matching ran ("29 proposed for 40 open requests (first-come would fill 26)", solved in 3.2 ms). The explanation and Impact Explorer rendered, and the approval created HO-3006.
- The handoff for HO-3006 went reserved → handed off → completed, with a 5-step history.
- Evidence lab → Reproduce gave 4/4 matches with the published numbers.

The hosted Supabase workspace is **not** configured on this deployment (optional; see DEPLOYMENT.md §3).
