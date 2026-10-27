# Threat model, security checklist and penetration-test plan

No external security review or penetration test has taken place. This document prepares for one.

## Assets

1. **Recipients' requests:**
   - pseudonym, equipment needs, town, messages
   - assisted-entry consent notes
2. **Donors' pickup addresses and private photos.**
3. **Integrity of matching and safety records:**
   - inspection results
   - approvals
   - the audit trail
4. **Organization identity:** verification status.
5. **Secrets:**
   - Supabase service role key, which is never used by the app
   - `RATE_LIMIT_SECRET`
   - the Anthropic key
6. **Paid AI budget.**

## Actors

- Anonymous visitors.
- Signed-in donors and recipients.
- Coordinators and admins of one organization.
- Staff of *another* organization.
- Platform administrators.
- Automated abuse: bots, credential stuffing.
- A compromised third party: map tiles, routing service.

## Trust boundaries and controls

| Boundary | Threat | Control | Tested |
|---|---|---|---|
| **Browser → database** | Write or approve bypassing the UI | Clients have SELECT only. Every write goes through SECURITY DEFINER functions that check membership and enforce state machines. | `database.test.ts`, `platform.test.ts` |
| **Browser → database** | Approve an unsafe pairing with a modified client | `_mr_incompatibility` re-checks every hard rule on proposal approval *and* override | `safety.test.ts` |
| **Browser → database** | Approve without inspection | Approval only through the checklist; legacy path closed (0007) | `hardening.test.ts` |
| **Browser → database** | Approve outdated data | Trigger makes proposals stale on any relevant change; stale approval refused | `hardening.test.ts` |
| **Organization → organization** | Read or change another organization's records | RLS on every table; membership checks in every function | `database.test.ts` |
| **Public → private data** | Pickup address, precise location, pending photos | Public listing function returns rounded coordinates and no donor fields; private bucket with storage RLS (0005) | `platform.test.ts`, `hardening.test.ts` |
| **Server → AI** | Prompt injection; invented listings | User text passed as delimited data; forced tool output validated with zod; AI only fills draft fields or filters, never records or decisions | unit tests on parsers |
| **Internet → API** | Abuse, cost exhaustion | Shared rate limiter (0006) per client. Daily AI budget that **fails closed** (no verified budget → no paid call). Input length caps. Forwarding headers trusted only on Vercel. | `rate-limit.test.ts`, real-DB `tests/stack/rate-limit.test.ts` |
| **Account → privileged action** | Stolen password used to verify fake organizations or add staff | Two-step verification (aal2) required by the database for platform verification and staff changes (0010) | `hardening.test.ts`, real Auth `mfa.test.ts` |
| **Organization → people** | Probing who has an account; adding people without consent | Invitations with identical responses for known and unknown emails (0010) | `hardening.test.ts` |
| **Shared link → photo** | An old signed URL used after withdrawal | 10-minute lifetime; new URLs refused at once (verified on real Storage) | `tests/stack/storage.test.ts` |
| **Third-party scripts** | Supply chain, XSS | No analytics or third-party scripts; CSP `default-src 'self'`; map tiles (and the optional routing service) are the only external hosts; fonts are self-hosted | headers in `next.config.mjs` |
| **Exports** | CSV formula injection | Cells beginning `= + - @` are prefixed | `export.test.ts` |
| **Auth** | Account enumeration, open redirect after sign-in | Identical messages for unknown accounts; `safeNext` allows same-origin paths only | `safe-next` unit tests |

## Known limitations (accepted for now, documented)

- **`script-src 'unsafe-inline'`.** A nonce-based CSP needs per-request rendering of every page in Next.js, which would turn the static pages into server-rendered ones (slower first load for older devices on slow connections).
  - The risk is reduced by React's escaping, by the absence of `dangerouslySetInnerHTML` with user data (only the fixed theme script uses it), and by `default-src 'self'`.
  - Revisit before handling more sensitive data.
- **MFA is TOTP only.** WebAuthn passkeys would be easier for some users. Recovery is manual by the owner (`OPERATIONS.md`).
- **Session expiry** follows Supabase defaults (1-hour access token, refresh token). Not changed or tested on the hosted project.
- **The shared rate limiter fails over to per-instance limits** for ordinary requests if the database is unreachable (degraded, not open). Paid AI calls stop instead.
- **A signed photo URL stays valid until it expires** (10 minutes) even after the item is withdrawn.

## Security checklist (pre-pilot)

- [ ] `npm audit` reports 0 findings on the deployed lockfile (true on branch `pilot-readiness`, 26 Oct 2026)
- [ ] Migrations 0005–0010 applied (`MIGRATIONS.md`); storage bucket private
- [ ] `RATE_LIMIT_SECRET` set (≥ 24 random characters) in Vercel **and** `rate_limit_config`; `/api/health` shows `shared`
- [ ] `AI_DAILY_BUDGET` set and a spend limit set on the Anthropic account
- [ ] Supabase Auth: email confirmation on; rate limits on; site URL and redirect URLs restricted to the production domain
- [ ] TOTP MFA enabled in Supabase Auth; all organization admins and platform admins enrolled before 0010
- [ ] No service role key in Vercel or in the repository (the secrets test enforces this for the repo)
- [ ] Security headers present on production (`curl -I`)
- [ ] Backups confirmed (`OPERATIONS.md`)

## Penetration-test plan (for an external tester)

**Scope:** a staging deployment and a separate Supabase project with test data only. **Never production.**

**Accounts provided:**

- 2 recipients
- 2 donors
- coordinator A and admin A at organization A
- coordinator B at organization B
- 1 platform admin

1. **Authorization:**
   - Using the Supabase REST and RPC endpoints directly with each role's token, try to read or write other users' and other organizations' rows.
   - Try to call every `mr_*` function outside the caller's role.
2. **Safety bypass:**
   - Approve an incompatible, stale or uninspected pairing.
   - Approve a rollator without a brake pass.
   - Double-book an item or a request, including concurrently.
3. **Storage:**
   - Read pending, rejected or withdrawn photos anonymously and as other users.
   - Upload outside your own folder.
   - Upload non-image content or oversized files.
4. **API:**
   - Get past the rate limit across IPs and headers.
   - Exhaust the AI budget.
   - Attempt prompt injection through the listing and search helpers.
5. **Web:**
   - XSS through every free-text field (descriptions, notes, messages, organization profile) rendered to other users.
   - Open redirect through `next=`.
   - CSRF on auth flows.
   - Clickjacking.
6. **Auth:**
   - Account enumeration.
   - Password reset token handling.
   - Session fixation.
   - Behaviour after account deletion.
7. **Privacy:**
   - Recover a precise donor location or identity from public listings, maps or exports.

**Deliverable:** findings with severity, reproduction steps and suggested fixes; a retest after fixes.
