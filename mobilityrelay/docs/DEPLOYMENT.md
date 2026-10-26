# Deployment

MobilityRelay deploys as a standard Next.js app on **Vercel**. The optional hosted workspace runs on **Supabase**. Neither needs a paid plan, and the core demo needs **no** third-party credentials at all.

## 0. Prerequisites

- Node.js 20 or newer (tested with Node 22)
- The repository on GitHub, with this app in the `mobilityrelay/` folder
- A Vercel account (free Hobby plan is fine)
- Optional: a Supabase account (free plan is fine)

## 1. Run locally

```bash
cd mobilityrelay
npm ci
npm run dev            # http://localhost:3000  (Demo Mode)
```

Production check:

```bash
npm run check          # typecheck + lint + unit/integration/security tests + original tests + build
npx playwright install chromium   # first time only, if needed
npm run test:e2e       # starts `next start` on port 3200 and runs the browser tests
npm run experiment     # reproduces the README experiment and prints a benchmark
```

## 2. Deploy the demo to Vercel (no database needed)

1. In Vercel, choose **Add New → Project → Import** your GitHub repository.
2. Set **Root Directory** to `mobilityrelay`. The framework is detected as Next.js; keep the default build command (`next build`) and output.
3. Leave the environment variables empty for a pure Demo Mode deployment.
4. Click **Deploy**.
5. **Verify** the live URL:
   - `https://<your-app>.vercel.app/api/health` returns `{"ok":true,...}`
   - `/` shows the landing page, and the preview toggles 4 of 6 → 5 of 6
   - `/demo/dashboard` shows the "Interactive demo · fictional data" badge and "26 of 40 / 29 of 40"
   - `/evidence` → **Reproduce** shows four green checks

You can also run the Playwright suite against the live site:

```bash
E2E_BASE_URL=https://<your-app>.vercel.app npm run test:e2e
```

## 3. Enable the live platform (Supabase)

Without these steps the public pages and the `/demo` work, and every live feature (search, accounts, donations, requests, organization workspaces) shows an honest "not configured on this deployment" notice. Nothing is simulated outside `/demo`.

1. Create a Supabase project (free plan is fine). Note the **Project URL** and the **anon public** key (Project Settings → API). **Never use the `service_role` key in this app.**
2. **SQL Editor**: paste and run, in order, each as its own query:
   1. `supabase/migrations/0001_schema.sql`
   2. `supabase/migrations/0002_functions.sql`
   3. `supabase/migrations/0003_platform.sql` (accounts, verification, donations, requests, messages, notifications, public search, photo storage)
   4. `supabase/migrations/0004_safety.sql` (server-side enforcement of every hard rule, inspection checklist, stale-proposal notifications)
   All four are additive: none drops or rewrites existing data. Run each once.
3. **Authentication → URL Configuration**: set *Site URL* to `https://<your-app>.vercel.app` and add `https://<your-app>.vercel.app/auth/callback` to *Redirect URLs* (email confirmation and password reset return there).
4. **Authentication → Providers → Email**: keep *Confirm email* on. Optionally lower the password minimum; the app enforces 10 characters with a number.
5. **Vercel → Project → Settings → Environment Variables** (Production), then **redeploy**:
   - `NEXT_PUBLIC_SUPABASE_URL` = Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = anon public key
   - optional `ANTHROPIC_API_KEY` (server-side; enables Claude in the listing assistant and search)
6. Sign up at `/signup`, confirm the email, then run `supabase/bootstrap.sql` (edited with your email) to make yourself a **platform administrator**.
7. Register the organization at `/org/register`, apply at `/org/settings`, approve it at `/admin`. It now appears on `/organizations`, accepts donations and requests, and its approved equipment appears in `/find` and `/map` with approximate locations.

**No seed data is ever written to the live database.** Use `/demo` for synthetic data.

### Verify a live deployment

- `/api/health` returns `{"ok":true,...}`; response headers include `content-security-policy`.
- `/find` shows "0 items available" (not the "not configured" notice) once the variables are set.
- Sign up → confirmation email → `/account` loads.
- End to end: donor submits at `/account/donations/new` → coordinator inspects in `/org/inventory` → requester submits at `/account/requests/new` → coordinator verifies, runs matching, approves → requester sees "Equipment set aside" and a notification.

## 4. Environment variables

See `.env.example`.

| Name | Exposed to browser | Required | Purpose |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes (public by design) | For the live platform | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes (public by design, RLS-protected) | For the live platform | Supabase anon key |
| `ANTHROPIC_API_KEY` | **No** (read only in a `server-only` module) | No | Claude for the listing assistant and NL search |
| `ANTHROPIC_MODEL` | No | No | Model override (default `claude-haiku-4-5`) |

A security test fails the build's test step if any non-public variable is read outside a `server-only` module. Never commit `.env.local`; it is git-ignored.

## 5. Troubleshooting

| Symptom | Fix |
| --- | --- |
| Vercel build "No Next.js version detected" | Root Directory must be `mobilityrelay`. |
| Vercel deployment "Blocked": commit email could not be matched | On the free plan Vercel blocks CLI deploys from a git folder whose commit author is not a team member. Deploy a clean copy without `.git`: `rsync -a --exclude node_modules --exclude .git --exclude .next mobilityrelay/ ~/mr-deploy/ && cd ~/mr-deploy && npm ci && npx vercel --prod`. |
| "Invalid API key" | `NEXT_PUBLIC_SUPABASE_ANON_KEY` holds the wrong value. Replace it in Vercel → Settings → Environment Variables (type Config), then redeploy. |
| Live pages still say "not configured" | Environment variables were added but the app was not redeployed. Redeploy. |
| Confirmation link goes to localhost | Set Site URL and Redirect URLs in Supabase (step 3). |
| Map shows pins without streets | The tile server (tiles.openfreemap.org) is unreachable from that network; the list view has the same information. |
| Fonts look different | Google Fonts is blocked on that network; the app falls back to system fonts. This is harmless. |
| Demo numbers differ from the script | Press **Reset demo data**. Waiting days grow with real time, so a queue that hasn't been reset for many days can shift slightly. |
| `/login` says no workspace is configured | Env vars are missing or the deployment wasn't redeployed after adding them. |
| Sign-in works but you see "not a member of any organization" | Run `supabase/bootstrap.sql` with that user's email. |
| `permission denied` errors in the hosted workspace | Expected for direct table writes. Writes go through `mr_*` functions; make sure migration 0002 ran completely. |
| Playwright can't find a browser | Run `npx playwright install chromium`. |

## 6. Deployment status

See the **Deployment status** section of `TEST_REPORT.md` for which steps have actually been verified on a live URL.
