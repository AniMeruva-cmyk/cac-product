# MobilityRelay

**Every donated wheelchair, matched to the person it fits.**

MobilityRelay helps equipment-reuse organizations allocate inspected, approved mobility equipment (manual wheelchairs, transport chairs, walkers, rollators, knee scooters, shower chairs) across their whole waiting list at once, instead of first-come, first-served. Allocation runs on an explainable, globally optimal matching engine (the Hungarian algorithm), and coordinators approve every assignment and handoff.

A 2026 Congressional App Challenge entry. **All demo data is synthetic. "Charlotte Mobility Exchange" is a fictional demo organization. Results are simulated, not measured real-world impact.**

This folder is the full application. The original single-file prototype remains unchanged in `../cac-product/`. Its engine is preserved verbatim in `legacy/engine.js` and reproduced exactly by the new engine's legacy mode.

## Quick start

```bash
npm ci
npm run dev          # http://localhost:3000 — opens in Demo Mode, no account needed
```

Requires Node.js 20+.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build && npm start` | Production build and server |
| `npm test` | 94 unit, integration (incl. real-Postgres migration tests) and security tests |
| `npm run test:legacy` | The original prototype's 10 tests, run unchanged in Node |
| `npm run test:e2e` | 22 Playwright end-to-end and accessibility tests (run `npx playwright install chromium` once) |
| `npm run experiment` | Reproduces the README experiment and benchmarks the solver |
| `npm run check` | typecheck + lint + tests + legacy tests + build |

## What's in the app

| Route | Purpose |
| --- | --- |
| `/` | What MobilityRelay does, with a live interactive comparison |
| `/dashboard` | Live metrics, method comparison on current data, next actions, activity |
| `/inventory` | Add, edit, inspect, approve or reject, mark unavailable, withdraw; search, filter, history |
| `/requests` | Add, edit, verify, prioritize, cancel, close, reopen; search, filter, history |
| `/matching` | Run the optimizer; explanations; approve or reject; **Assignment Impact Explorer**; what-if simulation |
| `/compare` | First-come vs. MobilityRelay on identical input, assignment by assignment |
| `/evidence` | Seeded experiments, README reproduction, CSV export, live benchmark |
| `/handoffs` | Proposed → approved → reserved → handed off → completed; cancel and expiry |
| `/audit` | Append-only audit trail |
| `/methodology` | Algorithm, constraints, limitations, ethics, built vs. proposed |
| `/login` | Coordinator sign-in for a hosted Supabase workspace (optional) |

## How the engine works (summary)

Hard constraints: approved and available; accepted type; weight capacity ≥ need; wheelchair seat width within 1 inch; not vetoed. For each allowed pair:

```
cost = −(F + 120 × urgency + 2 × daysWaiting) + miles + 4 × |seat-width difference|
```

`F` is 100,000 in the original. The current engine (v2) raises it automatically when needed, so "fill the most requests" always comes first. The engine pads the matrix with zero-cost dummies and solves it with the Hungarian algorithm in O(n³). Details: [docs/ALGORITHM_EXPLANATION.md](docs/ALGORITHM_EXPLANATION.md).

## Simulated results (reproduced exactly)

200 scenarios, 24 items and 32 requests each, seeds 2026–2225:

| Average per scenario | First-come | MobilityRelay |
| --- | --- | --- |
| Requests filled (of 32) | 20.60 | 21.05 |
| Urgent requests filled | 64.8% | 91.8% |
| Miles per match | 13.5 | 12.2 |

MobilityRelay filled more requests in 77 scenarios, tied in 123 and never filled fewer.

## Documentation

- [Existing system audit](docs/EXISTING_SYSTEM_AUDIT.md)
- [Technical architecture](docs/TECHNICAL_ARCHITECTURE.md)
- [Algorithm explanation](docs/ALGORITHM_EXPLANATION.md)
- [Test report](docs/TEST_REPORT.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Three-minute demo script](docs/DEMO_SCRIPT.md)
- [Submission description](docs/SUBMISSION_DESCRIPTION.md)
- [AI usage disclosure](docs/AI_USAGE_DISCLOSURE.md)
- [Student review guide](docs/STUDENT_REVIEW_GUIDE.md)

## Safety and privacy

Equipment is never auto-approved, and assignments are never auto-shipped. MobilityRelay gives no medical advice. Requests store initials, logistics and a town only. The hosted workspace uses Row Level Security and server-side functions. No HIPAA assessment has been performed, so do not store real patient records without a privacy and legal review.
