# Staging: what was verified, and how to repeat it on hosted Supabase and Vercel

**Status, 27 Oct 2026:**

- No hosted staging project or Vercel preview exists yet. Creating them needs the owner's Supabase and Vercel accounts.
- The same tests were run against a **local stack of Supabase's own servers**. This document explains both setups.

## A. Local real-server stack (done)

`scripts/local-stack/stack.sh` runs the following, all bound to 127.0.0.1:

| Component | Version / source |
|---|---|
| PostgreSQL | 16 |
| Supabase Auth (GoTrue) | v2.189.0 release binary from github.com/supabase/auth |
| PostgREST | v12.2.12 release binary |
| Supabase Storage API | v1.84.25 built from github.com/supabase/storage, file backend |
| Gateway | small path-routing gateway (`/auth/v1`, `/rest/v1`, `/storage/v1`) |
| Mail catcher | for confirmation, reset and magic-link emails |

`roles.sql` reproduces the roles and default grants a hosted project has before any app migration. The script applies `supabase/migrations/*.sql` in order and records each file's SHA-256 in `mr_local_migrations`.

```
SB=/opt/sb scripts/local-stack/stack.sh reset           # fresh database, all migrations
SB=/opt/sb scripts/local-stack/upgrade-test.sh          # 0004 populated -> latest, backup + restore check
SB=/opt/sb scripts/local-stack/rollback-test.sh         # latest -> 0004 via supabase/rollback, schema diff
STACK_URL=... STACK_ANON_KEY=... STACK_SERVICE_KEY=... STACK_MAIL_URL=... STACK_JWT_SECRET=... STACK_DB_URL=... npm run test:stack
HOSTED_BASE_URL=http://localhost:3311 ... npx playwright test -c playwright.hosted.config.ts
```

The service-role and JWT values for the local stack are generated locally and are test-only.

### Verified on the local stack

| Area | Result |
|---|---|
| Fresh install of 0001–0010 | All applied in order |
| Upgrade from a populated 0004 database | Row counts kept and existing values not rewritten. Pending photos became private; the listed item's photo stayed visible through a signed URL. Pre-upgrade proposals go stale when their item changes. |
| Backup / restore | `pg_dump` before the upgrade restores into a scratch database with the same rows |
| Rollback 0010 → 0005 | The resulting public schema, storage policies, bucket setting and function privileges are **identical** to a fresh 0004 database. Re-applying forward then passes every stack test. |
| Storage | Bucket private, so the public URL fails. Only own-folder uploads are allowed; HTML and files over 5 MB are refused; other donors cannot overwrite or delete. Visibility: pending → only donor and organization; approved at a verified organization → anyone; unavailable, withdrawn, reserved and rejected → private again; a deleted account's token cannot read. |
| Signed URLs | **A URL issued while the item was public still works after withdrawal, until it expires.** Hence the 10-minute lifetime (`SECURITY.md` §5). |
| Auth | See `SECURITY.md` §3 |
| RLS | Other organizations, donors, recipients and visitors read none of organization A's private rows. No table accepts direct writes from any role. RPC argument tampering is refused. A coordinator is refused admin-only actions. Only platform admins verify organizations. Every non-public function is unexecutable by `anon`; all internal `_mr_*` helpers are unexecutable by clients (whole-schema check). |
| Workflow | Donation → inspection → approval → verified request → match run → approval → reservation → handoff → completion; cancellation with reason; automatic expiry; rejected items never matchable; changed needs → stale; missing measurements refused; open-request limit; paused intake; pilot metrics equal actual rows and are isolated per organization |
| App against the stack | `/api/health` `functioning: true`; the browser journeys listed in `SECURITY.md` §3 |

### Not verifiable locally

- The hosted email provider
- Hosted Auth rate limits and project settings
- Vercel edge headers
- Real map tiles and a real routing service

## B. Hosted staging (to do, about 30 minutes, owner)

1. **Create a separate Supabase project**, for example `mobilityrelay-staging`, on the free plan. Never reuse production keys or data.
2. **Authentication settings:**
   - Email confirmation: on.
   - Site URL: the Vercel preview URL.
   - Redirect URLs: `https://<preview-host>/**`.
   - MFA → TOTP: enabled.
3. **SQL editor:** run `supabase/migrations/0001…0010` in order. Record each file's SHA-256 (`shasum -a 256 supabase/migrations/*.sql`).
4. **Platform administrator:**
   - Sign up in the preview.
   - Run `supabase/bootstrap.sql` with that email.
   - Enrol two-step verification in Account → Settings.
5. **Rate limiter:**
   - Generate a secret: `openssl rand -hex 24`.
   - In SQL, run `insert into public.rate_limit_config (id, secret) values (1, '<secret>');`
   - In Vercel **Preview** environment variables, set the same value as `RATE_LIMIT_SECRET`.
6. **Vercel preview:** push `release-candidate` and set **Preview-only** environment variables:
   - `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (from staging)
   - `RATE_LIMIT_SECRET`
   - `AI_DAILY_BUDGET=20`
   - optionally `ANTHROPIC_API_KEY`, with a low spend limit on the Anthropic account

   Do not change Production variables.
7. **Check:**
   - `https://<preview>/api/health` should show `"status":"ok"` and `"rateLimit":{"configured":true,"reachable":true,"functioning":true,...}`.
   - `curl -I https://<preview>/` should show the CSP header containing the staging origin.
8. **Run the automated suites against staging** from a trusted machine. Keep the service-role key in your shell only, never in the repo or in Vercel:
   ```
   STACK_URL=https://<staging-ref>.supabase.co STACK_ANON_KEY=<anon> STACK_SERVICE_KEY=<service_role> npm run test:stack
   ```
   - Without `STACK_MAIL_URL`, the tests confirm accounts through the Auth admin API, so no email is sent. The four email-link tests are skipped.
   - Test them by hand with a real inbox, per step 9.
9. **Manual browser checks on the preview** (Chrome, Firefox and Safari):
   - signup email arrives and its link returns to the preview
   - password reset
   - map tiles render, with OpenFreeMap/OpenStreetMap attribution
   - zoom, pan and popups work
   - a donation with a photo is private until approved
   - AI search with and without the key
10. **Routing (optional):** if you run an OSRM server, set `NEXT_PUBLIC_ROUTING_URL` and run `ROUTING_URL=<url> npx vitest run -c vitest.stack.config.mts tests/stack/routing-service.test.ts`.
11. **Record the results** in `TEST_REPORT.md` under "Hosted staging". Only then consider the release gates in `PILOT_READINESS.md`.
