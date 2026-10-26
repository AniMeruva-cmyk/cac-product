# Security and privacy controls

What protects MobilityRelay's users, where each control lives, and how it is tested. "Tested" means an automated test in this repository exercises it; see `TEST_REPORT.md`.

## Identity and access

| Control | Where | Tested |
| --- | --- | --- |
| Email + password accounts with email confirmation; non-enumerating password reset | Supabase Auth; `/signup`, `/reset-password`, `/auth/callback` | Manually on a live project only (needs Supabase) |
| Optional TOTP multi-factor authentication | `/account/settings` (Supabase MFA) | Not automated |
| Open-redirect guard on `next=` parameters | `src/lib/safe-next.ts` | Unit-level by construction; reviewed |
| Roles: donor/requester (any account), organization coordinator/admin (membership), platform administrator (`platform_admins` table) | migrations 0001–0003 | `tests/integration/platform.test.ts` |
| Only platform administrators can verify an organization; nobody can mark themselves verified | `mr_review_verification` | Yes |
| Row-level security on every table; owners see only their own donations, requests, messages, notifications and saved listings | migrations | Yes (cross-user isolation tests) |
| All writes through `SECURITY DEFINER` functions that re-check membership and validate input inside one transaction | `mr_*` functions | Yes |
| Double booking impossible: partial unique indexes plus row locks | 0001, 0002 | Yes (concurrent-style test) |
| Approval re-checks inspection, type, capacity and seat width server-side | `mr_approve_*` | Yes |

## Privacy

- Public listings come only from verified organizations, only approved and available items, and coordinates are rounded to a 0.02° grid (~1 mile) **inside the database** before they leave it. Donor identity and pickup address are never returned publicly (tested).
- Requests store initials or a pseudonym; forms warn against medical details.
- Messages are visible only to the requester and that organization's staff (tested).
- Account deletion cancels open requests, withdraws un-inspected donations, unlinks the user from records an organization must keep, and deletes notifications, saved listings and memberships (tested).
- The demo (`/demo`) keeps synthetic data in the browser and makes **no** requests to Supabase (Playwright test watches network traffic).

## Abuse limits

- Database: at most 3 organizations per creator, 10 pending donations per donor, 5 open requests per requester, 30 messages per hour, 6 photos per item (tested).
- AI routes: 10 (listing) / 20 (search) requests per minute per client, input length caps, zod-validated output. In-memory limiter: per server instance, best-effort.
- Uploads: Supabase Storage bucket limited to 5 MB JPEG/PNG/WebP; each user can write only under their own folder; the photo row is accepted only if its path starts with the user's id (tested).

## Browser hardening

`next.config.mjs` sends Content-Security-Policy (`default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, connect/img limited to Supabase and the map tile host), HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, a strict referrer policy and a Permissions-Policy. Script-src includes `'unsafe-inline'` because the App Router emits inline bootstrap scripts and the app has no nonce middleware; this is a known limitation. User text is rendered as text (React escaping; map popups use `textContent`).

## Secrets

- The browser receives only the Supabase URL and anon key, which are public by design.
- `ANTHROPIC_API_KEY` is read only in `src/lib/ai/claude.ts`, which imports `server-only`; a test fails if any non-public variable is read elsewhere.
- A test scans source, migrations and docs for service-role keys, JWTs, private keys and tokens.

## AI safety boundaries

Claude is optional and advisory. It fills **draft** form fields from the donor's own sentence (numbers must literally appear in that sentence) and turns a search sentence into filters that are then run as a normal database query, so it cannot invent listings, approve equipment, judge medical suitability or make allocation decisions. User text is passed inside delimiters with an instruction to treat it as data.

## Known gaps

- Server-side approval re-checks the core rules (inspection, availability, type, capacity, seat width). The extended requirements (doorway width, folding, handle height, brakes, travel limit, delivery) are enforced by the optimizer and shown in each explanation, but are not yet re-checked by the database at approval time.
- No external penetration test or accessibility audit.
- Rate limits for AI routes are per instance, not global.
- Live-database behavior is verified with an embedded PostgreSQL (PGlite) plus an auth stub; it has not yet been exercised end-to-end on the hosted project at the time of writing (see `TEST_REPORT.md`).
