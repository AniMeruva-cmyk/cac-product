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
- AI routes: 10 (listing) / 20 (search) requests per minute per client, input length caps, zod-validated output.
  - **Shared limiter (migration 0006):** counters live in PostgreSQL and are shared by every serverless instance. Only the server can call `mr_rate_hit`, because it must present `RATE_LIMIT_SECRET`, which clients never see; without that, a visitor could use up another visitor's allowance. Tested in `tests/integration/hardening.test.ts` and `tests/unit/rate-limit.test.ts`.
  - **Fallback:** if the secret isn't configured, or the database can't be reached, the routes fall back to the per-instance limiter. Requests are still limited, not let through. `/api/health` reports which mode is active (`rateLimit: shared | per-instance`).
  - **AI budget:** at most `AI_DAILY_BUDGET` paid model calls per UTC day across all visitors (default 500). After that, the keyword parser answers instead, and a structured `ai.budget_exhausted` warning is written to the server logs.
  - **Client identity:** the client is identified by `x-real-ip`, falling back to `x-forwarded-for`. Vercel overwrites both at its edge, so a client can't spoof them there.
- Uploads: Supabase Storage bucket limited to 5 MB JPEG/PNG/WebP; each user can write only under their own folder; the photo row is accepted only if its path starts with the user's id (tested).
- **Private photos (migration 0005):** the bucket is private, and every read goes through storage RLS and a one-hour signed URL.
  - Anyone can read a photo only while its item is publicly listed: approved, available, and at a verified organization.
  - Otherwise only the uploader and the receiving organization's staff can read it.
  - Pending, rejected, withdrawn, reserved and handed-off items' photos are not public.
  - The browser re-encodes photos to strip EXIF and location data before upload.
  - Tested against `mr_photo_readable` for anonymous visitors, other users, other organizations, the uploader, staff, and the change on approval and withdrawal. The storage policy itself only exists on Supabase, so it still has to be checked on the hosted project (see `PILOT_READINESS.md`).

## Browser hardening

`next.config.mjs` sends Content-Security-Policy (`default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, connect/img limited to Supabase and the map tile host), HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, a strict referrer policy and a Permissions-Policy. Script-src includes `'unsafe-inline'` because the App Router emits inline bootstrap scripts and the app has no nonce middleware; this is a known limitation. User text is rendered as text (React escaping; map popups use `textContent`).

## Secrets

- The browser receives only the Supabase URL and anon key, which are public by design.
- `ANTHROPIC_API_KEY` is read only in `src/lib/ai/claude.ts`, which imports `server-only`; a test fails if any non-public variable is read elsewhere.
- A test scans source, migrations and docs for service-role keys, JWTs, private keys and tokens.

## AI safety boundaries

Claude is optional and advisory. It fills **draft** form fields from the donor's own sentence (numbers must literally appear in that sentence) and turns a search sentence into filters that are then run as a normal database query, so it cannot invent listings, approve equipment, judge medical suitability or make allocation decisions. User text is passed inside delimiters with an instruction to treat it as data.

## Known gaps

- No external penetration test or accessibility audit.
- Shared rate limiting is only active once `RATE_LIMIT_SECRET` is set in Vercel and in `public.rate_limit_config`.
- Live-database behavior is verified with an embedded PostgreSQL (PGlite) plus an auth stub; it has not yet been exercised end-to-end on the hosted project at the time of writing (see `TEST_REPORT.md`).

## Added 26 Oct 2026 (migration 0004)

- `_mr_incompatibility` now enforces every hard rule the engine enforces, for optimizer approvals and manual overrides alike; `tests/integration/safety.test.ts` calls the RPCs directly to try to approve unsafe pairs (too wide, unknown width, seat depth, folding, handle height, delivery, travel distance, rollator brakes not recorded, client-crafted proposals, stale proposals) and confirms each is refused.
- Inspections go through `mr_record_inspection` with a type-specific checklist; approval is refused unless every check is answered and passes; rollators require a passing brake check; "needs more information" keeps the item out of matching and notifies the donor.
- Coordinators are notified when proposals go stale.
- Photos are re-encoded in the browser before upload, removing EXIF/GPS metadata.
- Assisted requests record staff confirmation of the person's consent; no one gains access to another person's account.

The earlier "Known gaps" item about extended requirements not being re-checked by the database is resolved. Remaining gaps: per-instance AI rate limiting; public photo bucket (random URLs, listed only for approved items; private bucket + signed URLs recommended before a pilot); no external security review.

## Dependency audit (Oct 26, 2026, `npm audit`, 7 findings) — superseded below

All offered fixes are major-version upgrades; none were applied for the competition release.

| Package | Severity | Used in | Reachable in production? | Action |
|---|---|---|---|---|
| maplibre-gl 4.7.1 | critical (GHSA-jrc7-96c5-q579, sanitizer bypass) | `/map`, `/find` map view | 4.7.1 has no sanitizer: its attribution control writes the remote style's attribution HTML with `innerHTML`. Popups use `setDOMContent` (not HTML). | Turned the built-in attribution control off and render a static text credit in React, removing the only path where remote HTML reached the page. Upgrade to 6.x after the competition. |
| zod 3.25 | high (GHSA-mrhx-c7xc-m3w5, memory exhaustion on oversized constrained collections) | client forms; `/api/ai/*` | Low: API bodies are `{ text }` strings capped at 300/600 chars with a content-length check; arrays are only parsed from the AI response, which is size-limited. | Plan zod 4 migration. |
| postcss (inside next 15) / next | high / moderate | build time only | No: postcss only processes the app's own CSS at build time. | Upgrade with Next 16 later. |
| vitest, @vitest/mocker, tinypool | critical / moderate | tests only (devDependency) | No: not shipped. Only matters when running the test runner with network exposure. | Upgrade vitest to 5 later. |

### Remediation on the `pilot-readiness` branch (Oct 26, 2026)

`npm audit` now reports **0 findings**. These were upgrades on a development branch; nothing was deployed.

| Package | From → to | Changes needed | Verified by |
|---|---|---|---|
| next / eslint-config-next | 15.5.28 → 16.4.3 (Turbopack build) | Flat ESLint config. Two React-compiler rules were reviewed: the set-state-in-effect rule is off, because those effects read browser-only storage after hydration. Intentional full-page reloads after sign-out are annotated. | Build, 54+ browser tests |
| postcss (inside Next) | fixed by Next 16 | none | `npm audit` |
| zod | 3.25.76 → 4.6.7 | `invalid_type_error` replaced by `error` | Unit and integration tests, form validation tests |
| maplibre-gl | 4.7.1 → 6.16.0 | ESM named imports. The worker file is served from `/public/vendor` because the bundler doesn't emit it (`scripts/copy-maplibre-worker.mjs`). The built-in attribution control is restored, now sanitized in 6.x, so the OpenStreetMap/OpenMapTiles credit stays. | Map pages load with no worker errors; tile rendering still needs a check on a preview deployment |
| vitest | 3.2.7 → 5.0.5 | none | All suites |

### Browser hardening on `pilot-readiness`

- Fonts are self-hosted (`@fontsource`), so the CSP's `style-src` and `font-src` are `'self'` only and no visitor IP reaches Google Fonts.
- Zod is configured `jitless` (`src/lib/zod.ts`); it no longer attempts `new Function()`, which the CSP refused and Lighthouse reported.
- An optional routing service origin (`NEXT_PUBLIC_ROUTING_URL`) is added to `connect-src` only when set.
- `script-src 'unsafe-inline'` remains (see `THREAT_MODEL.md`, known limitations).
