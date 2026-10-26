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
   - `/dashboard` shows the "Demo mode" badge and "26 of 40 / 29 of 40"
   - `/evidence` → **Reproduce** shows four green checks

You can also run the Playwright suite against the live site:

```bash
E2E_BASE_URL=https://<your-app>.vercel.app npm run test:e2e
```

## 3. Optional: enable the hosted Organization Workspace (Supabase)

1. Create a Supabase project. Note its **Project URL** and **anon public** API key (Project Settings → API). **Never use the `service_role` key in this app.**
2. Open **SQL Editor**, then paste and run, in order:
   1. `supabase/migrations/0001_schema.sql`
   2. `supabase/migrations/0002_functions.sql`
3. Go to **Authentication → Users → Add user**, create the administrator (email and password), and tick *Auto Confirm User*.
4. In the SQL editor, edit and run `supabase/bootstrap.sql` to create the organization and attach the admin.
5. Under **Authentication → Providers → Email**, you may disable public sign-ups. The app has no sign-up page.
6. In Vercel → Project → **Settings → Environment Variables**, add the following, then **redeploy**:
   - `NEXT_PUBLIC_SUPABASE_URL` = the Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = the anon public key
7. Visit `/login`, sign in as the admin, and the app switches to "Organization workspace" mode. The workspace starts empty: add equipment and requests, or use it for a pilot. Visitors who are not signed in still see the demo.

**Seed data for the hosted workspace:** none is loaded automatically, so a real organization never receives fake records. Use the demo for synthetic data.

## 4. Environment variables

See `.env.example`. Only two variables exist, both public by design (protected by RLS):

| Name | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | No | Enables the hosted workspace |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | No | Anon key for Supabase Auth and RLS-protected reads |

Never commit `.env.local`; it is git-ignored.

## 5. Troubleshooting

| Symptom | Fix |
| --- | --- |
| Vercel build "No Next.js version detected" | Root Directory must be `mobilityrelay`. |
| Fonts look different | Google Fonts is blocked on that network; the app falls back to system fonts. This is harmless. |
| Demo numbers differ from the script | Press **Reset demo data**. Waiting days grow with real time, so a queue that hasn't been reset for many days can shift slightly. |
| `/login` says no workspace is configured | Env vars are missing or the deployment wasn't redeployed after adding them. |
| Sign-in works but you see "not a member of any organization" | Run `supabase/bootstrap.sql` with that user's email. |
| `permission denied` errors in the hosted workspace | Expected for direct table writes. Writes go through `mr_*` functions; make sure migration 0002 ran completely. |
| Playwright can't find a browser | Run `npx playwright install chromium`. |

## 6. Deployment status

See the **Deployment status** section of `TEST_REPORT.md` for which steps have actually been verified on a live URL.
