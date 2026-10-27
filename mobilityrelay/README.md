# MobilityRelay

**Every donated wheelchair, matched to the person it fits.**

MobilityRelay helps equipment-reuse organizations allocate inspected, approved mobility equipment (manual wheelchairs, transport chairs, walkers, rollators, knee scooters, shower chairs) across their whole waiting list at once, instead of first-come, first-served. Allocation runs on an explainable, globally optimal matching engine (the Hungarian algorithm), and coordinators approve every assignment and handoff.

A 2026 Congressional App Challenge entry. **All demo data is synthetic. "Charlotte Mobility Exchange" is a fictional demo organization. Results are simulated, not measured real-world impact.**

This folder is the full application. The [repository README](../README.md) is the complete project overview. The original single-file prototype remains unchanged in `../cac-product/`. Its engine is preserved verbatim in `legacy/engine.js` and reproduced exactly by the new engine's legacy mode.

## Quick start

```bash
npm ci
npm run dev          # http://localhost:3000 — public pages + /demo work with no account or database
```

Requires Node.js 20+.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build && npm start` | Production build and server |
| `npm test` | Unit, integration (incl. real-Postgres migration tests) and security tests (212 on `release-candidate`; see [TEST_REPORT.md](docs/TEST_REPORT.md)) |
| `npm run test:stack` | Tests against real Supabase servers: a local stack (`scripts/local-stack`) or a hosted **staging** project; see [STAGING.md](docs/STAGING.md) |
| `npm run test:legacy` | The original prototype's 10 tests, run unchanged in Node |
| `npm run test:e2e` | Playwright end-to-end and accessibility tests, 74 on `release-candidate` (run `npx playwright install chromium` once) |
| `npm run experiment` | Reproduces the README experiment and benchmarks the solver |
| `npm run check` | typecheck + lint + tests + legacy tests + build |
| `python3 scripts/validate_documentation.py` | Checks that relative links in the README files resolve (Python 3.10+, standard library; development utility only) |

## What's in the app

**Live platform** (needs Supabase; see `docs/DEPLOYMENT.md`):

| Who | Where | What |
| --- | --- | --- |
| Anyone | `/find`, `/map`, `/organizations`, `/donate` | Search inspected, available equipment from verified organizations (approximate locations), filters in the URL, list or map, optional plain-language search |
| Donors | `/account/donations` | Six-step donation wizard with measurements, pickup details and photos; status from inspection to handoff; edit or withdraw while pending |
| Requesters | `/account/requests` | Request wizard with practical requirements (doorway, folding, travel limit or delivery, deadline); status, pickup details, private messages, cancel |
| Everyone signed in | `/account/notifications`, `/account/saved`, `/account/settings` | Notifications and preferences, saved listings, profile, optional two-factor sign-in, account deletion |
| Organizations | `/org/register`, `/org/settings`, `/org/*` | Register (unverified), apply for verification, staff, matching priorities; coordinator workspace: inventory, inspections, request verification, optimizer, approvals, overrides, reservations, handoffs, audit |
| Platform admins | `/admin` | Verify or decline organizations |

**Interactive demo** (`/demo`, fictional data in your browser only, never touches the database): role switcher, donor and requester journeys, the full coordinator workspace, a map of matches, and a **judge showcase** with six live demonstrations.

**Learn**: `/how-it-works`, `/methodology`, `/evidence`, `/architecture`, `/about`, `/accessibility`, `/privacy`, `/terms`, `/contact`.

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

- [Security and privacy controls](docs/SECURITY.md)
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
