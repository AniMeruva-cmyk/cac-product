# Issue inventory (audit of 26 Oct 2026)

Severity: Critical (safety/security or blocks use) · High · Medium · Low. Status reflects what was verified in this session.

| # | Severity | Issue | Root cause | Files | Correction | Test | Status |
|---|---|---|---|---|---|---|---|
| 1 | Critical | Database approval enforced only core rules; extended requirements (doorway, seat depth, fold, handle height, delivery, travel, rollator brakes) could be bypassed by calling the RPC directly or via manual override | `_mr_incompatibility` (0002) predates the v3 engine attributes | `supabase/migrations/0002_functions.sql`, new `0004_safety.sql` | Rewrote `_mr_incompatibility` in 0004 to enforce every engine rule; used by proposals and overrides; added `mr_check_pair` | `tests/integration/safety.test.ts` (direct RPC attempts) | Fixed; applied to the live database |
| 2 | Critical | Rollator with an unrecorded brake check was treated as compatible | Engine failed only on `brakesChecked === false` | `src/lib/engine/compatibility.ts` | Tri-state rule: only an explicit pass is accepted; unknown = not passed; same rule in SQL | `engine-v3.test.ts`, `safety.test.ts` | Fixed |
| 3 | High | Inspection was a single approve button; no checklist, no "needs more information" | Original prototype design | `inventory.tsx`, `commands.ts`, 0004 | Type-specific checklist, nothing pre-selected, approval requires all checks pass; `needs_info` outcome; checklist stored in `inspections.checklist` | workflow + safety tests, e2e | Fixed |
| 4 | High | "Invalid API key" on the live site | The anon-key environment variable had been saved with the text of a shell command (a paste error during setup) | Vercel project settings | Variable removed and re-added with the anon key by the owner; redeployed | Live `/find` returns "0 items available" from the database | Fixed, verified live |
| 5 | High | Live site showed the old navigation while new pages existed / 404 | Deploys from the git-linked folder were blocked by Vercel (commit author email not on the team), so an older build stayed live | Deployment process | Deploy from a clean copy without git metadata (`docs/DEPLOYMENT.md`) | Route checks on live site | Fixed, verified live (after redeploy) |
| 6 | High | Judge showcase scene 4 rendered nothing | `ImpactExplorer` returns null without an item/request; showcase passed neither | `showcase.tsx` | New Assignment Explorer with item picker, failing-rule reasons and embedded impact | e2e "showcase scenes" | Fixed |
| 7 | Medium | Stale proposals were marked stale silently | `_mr_stale` had no notification | 0004 | Coordinators notified ("Matching needs to be re-run") | `safety.test.ts` | Fixed |
| 8 | Medium | Body text 15px; many 11–13px labels; 32–40px buttons | Dense dashboard styling | `globals.css`, `tailwind.config.ts`, primitives | 18px rem-based scale, text-size preference, ≥45–50px controls | e2e size checks | Fixed |
| 9 | Medium | Public navigation organized around features, not tasks | Early IA | `site-chrome.tsx` | Find / Donate / How it works / Get help; demo kept separate | e2e | Fixed |
| 10 | Medium | Forms lost progress on reload; errors not summarized; generic "Continue" | Wizard state in memory | request/donation wizards | Save-and-resume drafts, error summary linked to fields, descriptive buttons, success screen | Manual; draft hook | Fixed (hosted forms need Supabase to exercise end to end) |
| 11 | Medium | Photo EXIF metadata (GPS) uploaded as-is | Direct upload | `donations/new/page.tsx` | Re-encode through canvas (strips metadata, max 1600px) | Manual review | Fixed (not automated) |
| 12 | Medium | No Spanish (updated below: #24) | — | `src/lib/i18n` | Structured dictionary for navigation, homepage, display settings, search questions; flagged for human review | e2e language test | Partial (forms and status pages still English) |
| 13 | Medium | No assisted-request path with consent | — | `request-form.tsx`, schemas, commands | Staff-entered requests require a consent confirmation; recorded in notes and audit | workflow test | Fixed |
| 14 | Low | Map pins were tiny focusable buttons | MapLibre markers | `map-view.tsx` | Pins hidden from assistive tech; list alternative on every map page | axe | Fixed |
| 15 | Medium | AI rate limiting is per server instance | In-memory limiter | `src/lib/rate-limit.ts` | Documented; shared store (e.g. Upstash/Redis) not added to avoid a new dependency before the deadline | — | **Fixed on `pilot-readiness`** (#19) |
| 16 | Medium | Photos live in a public bucket; a pending photo is reachable if its random URL is known | Public bucket for simplicity | 0003 storage | Paths are random UUIDs and only listed for approved items; private bucket + signed URLs recommended before pilot | — | **Fixed on `pilot-readiness`** (#18) |
| 17 | Low | Distances are straight-line between town centres | No routing provider configured | engine `opts.distance` hook | Explanations label distances as estimates; SQL travel check uses the same basis | engine tests | **Provider implemented on `pilot-readiness`** (#25) |

Preserved without change: Hungarian solver, legacy-mode parity with the original prototype (400 seeds), the published README experiment (20.60 / 21.05, 64.8% / 91.8%, 13.5 / 12.2 mi, 77/123/0), RLS model, double-booking indexes.


## Issue register: branch `pilot-readiness` (26 Oct 2026)

**Confirmed** = a reproduced defect. **Potential** = a risk without a demonstrated failure. Status describes the branch; nothing here is deployed.

| # | Type | Sev. | Issue | Root cause | Files | Fix | Verified by | Status |
|---|---|---|---|---|---|---|---|---|
| 18 | Confirmed | High | Pending, rejected and withdrawn photos were publicly readable by URL | Public bucket (public buckets bypass storage RLS) | 0003 | 0005: private bucket, storage policy via `mr_photo_readable`, signed URLs in the app | `hardening.test.ts` (function level; the storage policy needs a hosted check) | Fixed (branch) |
| 19 | Confirmed | Medium | AI rate limit reset per serverless instance | In-memory Map | `rate-limit.ts` | 0006 shared counter behind a server secret; per-instance fallback; daily AI budget; mode in `/api/health` | `rate-limit.test.ts`, `hardening.test.ts` | Fixed (branch); needs the secret set |
| 20 | Confirmed | Critical | `mr_inspect_equipment` could approve non-rollators **without** the checklist | 0004 patched only the rollator case | 0002/0004 | 0007: the old command can only reject; approval needs the checklist | `hardening.test.ts`, updated `safety.test.ts` | Fixed (branch) |
| 21 | Potential | Medium | Stale detection depended on each RPC remembering to call `_mr_stale` | Manual calls | 0002–0004 | 0007 triggers on equipment and requests; quiet for the approval itself | `hardening.test.ts` | Fixed (branch) |
| 22 | Confirmed | High | 7 dependency advisories, including MapLibre 4 writing remote attribution HTML unsanitized | Old majors | `package.json` | Next 16, Zod 4, MapLibre 6 (worker served from `/public`), Vitest 5; `npm audit` = 0 | All suites; `npm audit` | Fixed (branch); map tiles need a preview check |
| 23 | Confirmed | High | A search network failure looked like endless loading; an error string appeared next to "Searching…" | No timeout or error state | `find.tsx` | 15 s timeout, connection-error state with retry, status says "Results did not load" | `find-states.test.tsx` | Fixed (branch) |
| 24 | Confirmed | Medium | Forms, sign-in, status pages and help answers were English only | Partial i18n | many | Spanish for every customer journey; completeness test | `i18n.test.ts` | Fixed (branch); **needs human review** |
| 25 | Potential | Medium | Straight-line distance can understate travel | No routing | engine | `src/lib/routing` (OSRM-compatible, cache, plausibility, fallback) | `routing.test.ts` | Implemented; no production routing server chosen |
| 26 | Confirmed | Medium | The donate page said canes and crutches are accepted; the system has no such types | Copy drift | `donate/page.tsx` | Corrected and translated | Review | Fixed |
| 27 | Confirmed | Medium | The measuring guide told people to leave seat width blank, but the form requires it | Copy | `measure-guide.tsx` | Says "a measurement marked optional" | Review | Fixed |
| 28 | Confirmed | Low | Donation photo previews created a new object URL on every render (memory leak) | `URL.createObjectURL` in render | donation wizard | Memoized and revoked | Review | Fixed |
| 29 | Potential | Medium | Organizations could not limit the equipment types they accept | Missing setting | 0003 | 0009 column, admin RPC, enforced by triggers; settings UI | `hardening.test.ts` | Fixed (branch) |
| 30 | Potential | Medium | No real-outcome metrics separate from simulations | Missing | none | 0008 `mr_pilot_metrics`; `/org/pilot`; the demo refuses to show it | `hardening.test.ts` | Fixed (branch) |
| 31 | Potential | Medium | No data export for organizations | Missing | none | CSV export of equipment, requests, handoffs and audit, with formula-injection protection | `export.test.ts` | Fixed (branch) |
| 32 | Potential | Medium | `script-src 'unsafe-inline'` | Next.js inline bootstrap without nonces | `next.config.mjs` | Documented trade-off (a nonce would force dynamic rendering of every page) | `THREAT_MODEL.md` | Open (accepted, documented) |
| 33 | Potential | High | Hosted auth flows (confirmation, reset, deletion, MFA, session expiry) not tested on the real project | Needs real test accounts the owner creates | — | Checklist in `PILOT_READINESS.md` | — | Open |
| 34 | Potential | Medium | Notification text written by the database is English only | Text generated in SQL | 0003/0004 | Translate by `kind` on the client (future) | — | Open |
