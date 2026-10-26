# Technical Architecture

## Stack

| Layer | Choice | Why |
| --- | --- | --- |
| Framework | Next.js 15 (App Router), React 19, TypeScript (strict, `noUncheckedIndexedAccess`) | Static pages plus route handlers; deploys on Vercel with no configuration |
| Styling | Tailwind CSS 3 with CSS-variable design tokens; small hand-written components in the style of shadcn/ui | Consistent look with light and dark themes; no component-library lock-in |
| UI pieces | Radix Dialog (accessible modals), Lucide icons, Recharts | Accessibility and focus handling for free |
| Validation | Zod | One set of schemas for every write path |
| Hosted data | Supabase Postgres + Supabase Auth + Row Level Security | Real multi-user persistence without running a server |
| Tests | Vitest, PGlite (embedded Postgres), Playwright, axe-core | Unit, database, end-to-end and accessibility coverage |

There are no microservices, queues, caches or paid APIs.

## Layers

```
src/
  app/                    UI routes (presentation only)
    (site)/               public pages: /, /methodology, /login
    (app)/                coordinator app: /dashboard /inventory /requests /matching
                          /compare /evidence /handoffs /audit
    api/health/route.ts   route handler (deployment health check)
  components/             UI components (no business rules)
  lib/
    engine/               MATCHING ENGINE: pure functions, no I/O
      compatibility.ts    hard constraints
      hungarian.ts        solver
      allocate.ts         optimize() + firstComeFirstServed() + cost
      explain.ts          explanations, Impact Explorer, diffs
      metrics.ts          outcome metrics and statistics
      simulate.ts         seeded generator
      experiment.ts       experiments + CSV
      benchmark.ts        timing
    domain/               BUSINESS RULES
      types.ts            records and status enums
      schemas.ts          Zod validation (also privacy guards)
      commands.ts         every state change as a pure command (state machines + audit)
      engine-adapter.ts   records → engine input (single matchability rule)
      selectors.ts        dashboard figures
      seed.ts             synthetic demo organization
    data/                 PERSISTENCE / DATABASE ACCESS
      store.ts            DataStore interface
      demo-store.ts       browser localStorage implementation
      supabase-store.ts   Supabase implementation (reads via RLS, writes via RPC)
      workspace.tsx       React context choosing the store; toasts and undo
    supabase/config.ts    reads only the two public env vars
supabase/migrations/      schema, RLS, server-side command functions
legacy/                   verbatim original engine + Node runner for original tests
tests/                    unit, integration (incl. database), security, e2e
```

**Rule of the codebase:** pages call `run(command)`. Commands are validated and applied by `applyCommand()` (demo) or the matching Postgres function (hosted). Pages never mutate data themselves.

## Two persistence modes

### Demo Mode (default, used by judges)

- Synthetic data for **Charlotte Mobility Exchange — Demo Organization** (fictional), generated deterministically.
- Stored in `localStorage` under `mobilityrelay:demo:v1`. It survives refresh; **Reset demo data** restores the seed.
- Each dispatch re-reads storage, applies a pure command and writes back in one synchronous step. A second tab therefore cannot double-book: the state machine rejects the second attempt (tested).
- A "Demo mode" badge and a fictional-organization notice are always visible.
- Nothing pretends to be a database.

### Organization Workspace (Supabase)

- Enabled only when `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are set **and** a coordinator signs in at `/login`. Visitors who are not signed in still get the demo.
- **Reads:** `select` on tables, filtered by RLS to the user's organization.
- **Writes:** only through `SECURITY DEFINER` functions (`mr_*`). The anon and authenticated roles have no INSERT, UPDATE or DELETE rights. Each function checks membership, validates input, locks rows `FOR UPDATE` and enforces the state machine.
- The client first dry-runs the same TypeScript command for instant, identical error messages. The server remains the authority.
- **Double booking** is impossible at the database level, via partial unique indexes: `handoffs(org_id, equipment_id) WHERE status IN ('approved','reserved','handed_off')`, the same for request, and `reservations(org_id, equipment_id) WHERE released_at IS NULL`.
- **Integrity:** foreign keys, CHECK constraints (seat-width rule, ranges, pseudonym format, "held items must be approved"), enums, timestamps and per-org indexes.
- The matching engine runs in the coordinator's browser, and its output is stored as a match run. Proposals are only suggestions: `mr_approve_proposal` re-checks every hard constraint in SQL, so a forged proposal is refused (tested).

### Database tables

`organizations`, `memberships` (coordinator | admin), `regions`, `id_counters`, `equipment`, `inspections`, `requests`, `match_runs`, `proposed_matches`, `vetoes`, `handoffs`, `reservations`, `audit_events`.

## State machines

```
Equipment.inspection   pending ──approve──▶ approved
                       pending ──reject───▶ rejected     (reason required)
                       approved/rejected ──reopen──▶ pending
                       spec edit on approved ──▶ pending (re-inspection)
Equipment.availability available ⇄ unavailable;  available → withdrawn (terminal)
                       available → reserved (handoff approved) → handed_off
Request.status         active → reserved → fulfilled
                       active → cancelled | closed → (reopen) active
Request.verification   unverified → verified
Handoff                (proposed) → approved → reserved → handed_off → completed
                       approved | reserved → cancelled (reason; releases hold)
                       reserved → expired (window passed; releases hold)
Proposal               proposed → approved | rejected (veto) | stale
```

Any other transition is rejected with a clear message. This is tested in both the TypeScript and the SQL implementation.

## Authorization summary

| Actor | Can |
| --- | --- |
| Visitor / judge | Use Demo Mode in their own browser. No server writes are possible. |
| Coordinator (member) | Read their organization; run every workflow command via RPC |
| Organization admin | Everything a coordinator can do, plus add members (`mr_add_member`) |
| Service role (SQL editor only) | `mr_bootstrap_organization` to create an organization and its first admin |

Frontend checks exist for usability only. Enforcement is RLS plus server functions.

## Privacy

- Requests hold initials or a pseudonym, logistics and a town. Zod and SQL both reject full-name patterns, emails, long digit runs and common medical terms in notes.
- No diagnoses, contact details or addresses are stored.
- No HIPAA claim is made. A production deployment storing real recipients needs a privacy and legal review.

## Security headers

`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera, microphone and geolocation off). Set in `next.config.mjs`.

## Production platform (phase 2)

### Route map

| Area | Routes | Data |
| --- | --- | --- |
| Public | `/`, `/find`, `/map`, `/organizations`, `/donate`, `/how-it-works`, `/methodology`, `/evidence`, `/about`, `/architecture`, `/accessibility`, `/privacy`, `/terms`, `/contact` | Public security-definer functions (`mr_public_listings`, `mr_public_organizations`, `mr_public_stats`) |
| Auth | `/login`, `/signup`, `/reset-password`, `/update-password`, `/auth/callback` | Supabase Auth |
| Account (any signed-in user) | `/account`, `/account/donations[/new]`, `/account/requests[/new]`, `/account/saved`, `/account/notifications`, `/account/settings` | Owner RLS + `mr_*` RPCs |
| Organization | `/org/register`, `/org/settings`, `/org/{dashboard,inventory,requests,matching,compare,handoffs,audit}` | Membership RLS + RPCs, `SupabaseStore` |
| Platform admin | `/admin` | `platform_admins` |
| Demo (isolated) | `/demo`, `/demo/{showcase,donor,recipient,map}`, `/demo/{dashboard,…,audit,evidence}` | `DemoStore` in localStorage only |
| API | `/api/health`, `/api/ai/listing`, `/api/ai/search` | Server-only |

The coordinator pages are one implementation (`src/features/workspace/*`) mounted twice. `WorkspaceProvider mode="demo"` always constructs a `DemoStore`; `mode="org"` requires configuration and a session and constructs a `SupabaseStore`. There is no code path from `/demo` to the database, and a Playwright test asserts no Supabase request is made during a demo session.

### Lifecycle with accounts

```
Donor account ──mr_submit_donation──▶ equipment (pending, donor_user_id) ──coordinator inspects──▶ approved
Requester account ──mr_submit_request──▶ request (unverified, recipient_user_id) ──coordinator verifies──▶ verified
Coordinator ──runs optimizer in browser──▶ mr_record_match_run ──approve──▶ handoff (approved) ──reserve──▶ handed_off ──complete
Triggers on inspections / handoffs / requests ──▶ notifications (respecting each user's preferences)
```

Organizations start **unverified**: they can work privately, but cannot receive donations or requests or appear publicly until a platform administrator approves them.

### Engine v3

Optional measurements and logistics (seat depth ±2 in, overall width vs doorway, folding, handle height range, rollator brakes, delivery, maximum travel) are **hard requirements when stated**, and an unknown measurement fails a stated requirement. Preferences (type, condition, folding, wheels) and deadlines adjust the score but never block a match. A distance-provider hook allows routed distances; straight-line estimates are labeled as such in explanations. When none of the new fields are present, results are bit-identical to the original prototype (legacy parity tests).

### Maps

MapLibre GL with OpenFreeMap vector tiles (OpenStreetMap data, no key). If tiles cannot load, pins and routes render on a plain background. Every map has an equivalent list.

See `SECURITY.md` for controls and known gaps.
