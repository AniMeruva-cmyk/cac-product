# Security and privacy

**Last updated:** 27 October 2026.

This document separates what is running in production from what exists only on the development branch. Earlier versions mixed the two; that text is kept unchanged in `docs/history/SECURITY_2026-10-26.md`.

**Terms used:**

- **Production:** https://mobilityrelay.vercel.app, GitHub `main` 946180e, Supabase migrations 0001–0004.
- **Development branch:** `release-candidate`, built on `pilot-readiness`. Migrations 0005–0010 are not applied anywhere except test databases.
- **Local real-server stack:** Supabase's own open-source servers, run locally by `scripts/local-stack`:
  - PostgreSQL 16
  - Supabase Auth (GoTrue) v2.189.0
  - PostgREST 12
  - Supabase Storage v1.84.25

  It is **not** the hosted Supabase service. Hosted-only settings (email provider, rate limits, project configuration) can differ.

No external security review or penetration test has been done.

## 1. Protections currently deployed (production)

These are tested in this repository against an embedded PostgreSQL (PGlite) and, since 27 Oct, also against the local real-server stack.

| Protection | Where |
|---|---|
| Row-level security on every table. Clients have SELECT only; every write goes through SECURITY DEFINER functions that check membership and enforce state machines. | 0001–0003 |
| Hard safety rules re-checked by the database on every approval and override: type, capacity, seat width and depth, doorway width, folding, handle height, delivery, travel distance, rollator brakes, vetoes. | 0004 `_mr_incompatibility` |
| Inspection checklist; stale proposals refused | 0004 |
| Only platform administrators verify organizations | 0003 |
| Public listings: verified organizations only; coordinates rounded in the database; no donor identity or pickup address | 0003 |
| Pseudonyms only; forms warn about medical details | 0003, UI |
| Security headers: CSP (`default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`), HSTS, nosniff, `X-Frame-Options: DENY`, Referrer-Policy, Permissions-Policy | `next.config.mjs` |
| Secrets: the browser receives only the Supabase URL and anon key | secrets test |
| AI is advisory only. User text is passed as data and the output is validated; the AI never touches records or decisions. | `src/app/api/ai/*` |

**Weaknesses still present in production** (fixed only on the development branch, section 2):

- The photo bucket is public, so a pending or withdrawn item's photo is readable by anyone who has its path.
- Rate limits are counted per serverless instance.
- The AI budget is per instance.
- The legacy one-click inspection approval still exists.
- Staff can be added without consent, and the "no user with that email" error reveals whether an account exists.
- There is no two-step verification requirement for administrators.
- Dependencies have 7 `npm audit` findings (history file).

## 2. Protections implemented only on the development branch

| Protection | Where | Automated evidence |
|---|---|---|
| **Private photos.** Readable by anyone only while the item is approved, available and at a verified organization; otherwise only the uploader and that organization's staff. Signed URLs last 10 minutes. | 0005; `src/lib/supabase/client.ts` | PGlite `hardening.test.ts`; real Storage `tests/stack/storage.test.ts` |
| **Upload limits:** own folder only, JPEG/PNG/WebP, 5 MB; metadata stripped by re-encoding in the browser | 0003 bucket and policies; `strip-metadata.ts` | real Storage tests (folder, type, size); the hosted browser test uploads a real image |
| **Shared rate limiter.** Counters in PostgreSQL; only the server can call it, using `RATE_LIMIT_SECRET`. Atomic counting. | 0006; `src/lib/rate-limit.ts` | real database: 100 concurrent hits against a limit of 30 allow exactly 30; a wrong secret counts nothing |
| **Paid AI fails closed.** A model call happens only when the global daily budget is verified in the database. Otherwise the free parser answers. Retries consume budget too. | `rate-limit.ts`, `api/ai/*` | unit: outage, recovery, rejected secret, 50 concurrent requests against a budget of 10 |
| **Ordinary limits.** Documented per-instance fallback during a database outage (degraded, not open; logged). | `rate-limit.ts` | unit |
| **Client identity.** `x-real-ip` / `x-forwarded-for` trusted only on Vercel (`VERCEL=1`) or with `TRUST_PROXY_HEADERS=1`; otherwise one shared bucket. | `rate-limit.ts` | unit. **Not yet observed on a real Vercel deployment.** |
| **Health checks.** `/api/health` reports whether the limiter is configured, reachable and functioning, the AI mode and `ok`/`degraded`. It never reports values. | `api/health` | unit; the local stack showed `functioning: true` after a real probe bug was fixed |
| Approval only through the checklist; triggers mark proposals stale on any relevant change; reviewer recorded | 0007 | PGlite, real-stack workflow |
| Organizations choose accepted equipment types; the database enforces them | 0009 | PGlite, real stack |
| **Two-step verification (TOTP) required for:** verifying organizations, the verification queue, adding or inviting staff, removing staff, changing roles. The database checks the token's `aal` claim. There is an emergency owner switch; a missing settings row fails closed. | 0010 | PGlite (aal1/aal2); real Auth: enrolment, step-up after a fresh sign-in, wrong code refused, forged `aal2` claim refused, removing a factor needs aal2 |
| **Staff invitations.** Identical response for known and unknown emails (no account enumeration); single-use, expire after 14 days, can be revoked; last administrator protected. | 0010 | PGlite, real stack |
| **Organization website.** Must be a well-formed https address in the database (0003 already required `https://`); links are also built only from http(s) URLs. | 0003, 0010; `src/lib/safe-url.ts` | PGlite, unit |
| **Content Security Policy.** Supabase limited to the configured project origin (not `*.supabase.co`); fonts self-hosted; Zod in jitless mode; geolocation disabled | `next.config.mjs` | Lighthouse Best Practices 100; e2e checks the map worker under CSP |
| **Public search** uses an anonymous client, so an expired sign-in can't break it; URL filters are validated | `find.tsx` | unit |
| **Customer sign-out** in the account menu | `account-nav.tsx` | hosted browser test |
| **Structured logs** with sensitive-field redaction | `src/lib/log.ts` | unit (no secret in logs) |
| **Dependencies:** `npm audit` 0 findings | `package.json` | `npm audit` |

## 3. Protections verified against real Supabase servers

These ran against the local real-server stack, **not** hosted staging. Each test reads its configuration from environment variables, so the same command runs against a hosted staging project (`docs/STAGING.md`).

- `npm run test:stack`: 48 tests (6 files) pass; 5 skipped by design (the 2-phase upgrade test, run by its own script, and the routing-service contract test, which needs `ROUTING_URL`).
  - **Auth (10):** signup and confirmation, no enumeration, sign-out revokes the refresh token, refresh-token reuse refused, password reset (single use), magic link, expired and forged JWTs refused, account deletion.
  - **Storage (10):** see `docs/STAGING.md`.
  - **RLS and RPC tampering (10).**
  - **Rate limiter (5).**
  - **MFA (3).**
  - **Organization workflow (10).**
- `tests/hosted` (Playwright, Chromium), app built against the stack:
  - signup → email link → account; sign out / in; password reset by email
  - donation with a real image → private → inspected → publicly findable with photo and without the pickup address
  - Spanish carry-through on account pages
  - MFA enrolment from the written key and the sign-in code step
  - public map with live data
  - axe on 13 signed-in pages in English and Spanish
- **Upgrade, backup, restore and rollback** (`scripts/local-stack/upgrade-test.sh`, `rollback-test.sh`).

## 4. Protections still unverified

- Everything in sections 2–3 on **hosted** Supabase staging and a **Vercel preview**. In particular:
  - the hosted email provider and redirect URLs
  - hosted Auth rate limits
  - `x-real-ip` behaviour at Vercel's edge
  - MapLibre tile rendering with real tiles (tile hosts are unreachable from the build environment)
- Firefox and WebKit. Their browser downloads are blocked in the build environment.
- Road routing against a real OSRM service (no service reachable; contract test ready).
- Manual accessibility testing with assistive technology (`ACCESSIBILITY_TEST_PLAN.md`).
- External security review or penetration test (`THREAT_MODEL.md`).
- Backups and monitoring on the production services (`OPERATIONS.md`).

## 5. Known risks (accepted for now, documented)

| Risk | Why it remains | Mitigation |
|---|---|---|
| **`script-src 'unsafe-inline'`** | A nonce CSP in Next 16 needs a per-request proxy (`proxy.ts`) that makes every page dynamically rendered: slower first load for the people this site serves, and higher hosting cost. Not attempted on this branch. | React escaping; no `dangerouslySetInnerHTML` with user data; `default-src 'self'`; no third-party scripts. Revisit before handling more sensitive data. |
| **`style-src 'unsafe-inline'`** | Inline style attributes (charts, map) | Styles cannot run script |
| **An issued signed photo URL keeps working until it expires** (10 min), even after withdrawal. Verified on the real Storage API. | Supabase signed URLs are bearer tokens | Short lifetime. New URLs are refused immediately. Immediate revocation would need an app proxy route. |
| **Metadata stripping happens in the browser.** A modified client could upload a photo with its own location data. | Storage has no server-side transform here | Affects only the uploader's own privacy. Staff see photos before anything is public. |
| **Storage serves bytes with the declared image content type**, not a sniffed one | Supabase Storage behaviour | Only image types are allowed. Storage is a separate origin with no app cookies. Images render as `<img>`. |
| **Lost authenticator** | TOTP only | The owner deletes the factor in the Supabase dashboard after confirming identity (`OPERATIONS.md`) |
| Restoring the 0005 rollback script makes all photos public again | It is a rollback | Labelled as a privacy regression in the file |

## 6. Required production configuration

**Vercel:**

| Variable | Notes |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | |
| `RATE_LIMIT_SECRET` | 24+ random characters, server-only. Must match `rate_limit_config`. |
| `AI_DAILY_BUDGET` | |
| `ANTHROPIC_API_KEY` | Optional. Without a verified budget no paid call is made. |
| `NEXT_PUBLIC_ROUTING_URL` | Optional, https only |
| `TRUST_PROXY_HEADERS` | Only if not on Vercel |

Never set a service-role key in Vercel.

**Supabase:**

- Apply migrations 0005–0010 in order (`docs/MIGRATIONS.md`).
- Insert the rate-limit secret.
- Auth settings:
  - email confirmation on
  - site URL and redirect URLs restricted to the production domain
  - MFA (TOTP) enabled
  - Auth rate limits on
- Set a spend limit on the Anthropic account.
- Confirm backups on the plan in use.

## 7. Future improvements

- Nonce-based CSP once a dynamic-rendering cost is acceptable, or when Next supports hashes for static pages.
- An app-side photo proxy for immediate revocation, if organizations need it.
- WebAuthn passkeys as a second factor (more accessible than TOTP for some users).
- An external penetration test using the plan in `THREAT_MODEL.md`.
- Error monitoring with a privacy review (`OPERATIONS.md`).
