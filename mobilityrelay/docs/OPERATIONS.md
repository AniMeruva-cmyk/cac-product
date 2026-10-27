# Operations: monitoring, backups, migrations, incidents, recovery

**Nothing below is confirmed active on the production services** unless it says "verified".

- The hosting (Vercel) and database (Supabase) settings belong to the project owner.
- Each item lists how to turn it on and how to check it.

## Monitoring and error reporting

| What | How | Status |
|---|---|---|
| **Liveness and degradation** | `GET /api/health` returns `status` (`ok` / `degraded`), `rateLimit.{configured, reachable, functioning, mode}` from a real database probe (cached 30 s), and `ai` (`enabled` / `parser-only` / `not-configured`). States only, never values. Alert when `status` is `degraded` or the request fails. | Endpoint on the branch; verified against the local stack. External uptime check **not configured**. |
| **Server errors and events** | Structured JSON logs (`src/lib/log.ts`, sensitive field names redacted). Events: `rate_limit.degraded` (shared limiter not used: reason, HTTP status), `rate_limit.health_failed`, `ai.budget_unverifiable` (no paid calls), `ai.budget_exhausted` (once per instance per day), `ai.call_failed`. Search Vercel logs for `"event":"`. | Logs exist on Vercel. **Alerting not configured.** Suggested: a log drain or Vercel log alert on `ai.budget_unverifiable` and `rate_limit.degraded`. |
| **AI spending** | `AI_DAILY_BUDGET` caps paid calls per UTC day across all instances; set a hard monthly spend limit in the Anthropic console as the backstop. | Budget code on the branch. Anthropic limit: **owner to set**. |
| **Authentication errors** | Supabase dashboard → Auth logs (failed sign-ins, rate-limit hits). | Owner to review weekly. |
| **Storage failures** | Supabase dashboard → Storage logs; donors see "photos could not be sent" and can retry. | Owner to review. |
| **Failed approvals** | Refused approvals return a reason to the coordinator and are not recorded as decisions; the audit trail records every approval, override and cancellation. Database errors appear in Supabase API logs. | Available. |
| **Database** | Supabase dashboard: API errors, slow queries, auth logs. | Owner to review weekly during a pilot. |
| **Client errors** | None collected, which avoids third-party scripts and personal data. If needed, add a self-hosted collector after a privacy review. | Deliberately absent. |
| **Audit review** | The coordinator workspace audit trail plus CSV export. The organization lead reviews overrides and cancellations weekly. | Available. |

## Two-step verification recovery (lost phone)

1. Confirm the person's identity outside the app, for example a call to a number on file with the organization.
2. Supabase dashboard → Authentication → Users → the user → **MFA factors** → delete the factor.
3. Ask them to sign in and enrol again in Account → Settings.
4. Note it in your incident log. Never disable the requirement globally for one person. The emergency switch in `docs/MIGRATIONS.md` is for a rollout problem only.

## Photo retention

`scripts/ops/purge-photos.mjs` deletes stored photos of items withdrawn or rejected more than `RETENTION_DAYS` days ago (default 90). It is a dry run unless `--apply` is given.

- Run it monthly from a trusted machine with the service-role key in your shell only.
- Tested on the local stack. **Not scheduled anywhere yet.**

## Database migrations

1. Migrations are numbered and **never edited after they are applied**; changes go in a new file.
   - Applied to the live project so far: 0001–0004 (verified 26 Oct 2026).
   - New on this branch: 0005–0010.
   - Rollout, verification queries and rollback: `docs/MIGRATIONS.md`.
   - Tested rollback scripts: `supabase/rollback/`.
2. **Before applying:**
   - Run `npm test`. The integration tests apply every migration to an embedded PostgreSQL.
   - Take a backup (below).
   - Read each migration's rollback note.
3. **Apply** in order in the Supabase SQL editor, or with the Supabase CLI against a linked project. Record the SHA-256 of each file applied.
4. **After applying:** check `/api/health` and complete one coordinator flow on a test record.

## Backups

- **Supabase:** daily backups are included on paid plans. Point-in-time recovery is an add-on. **The free plan has no automatic backups you can restore yourself.**
  - Status for this project: **unverified**. The owner must check the plan in Supabase → Database → Backups.
- **Photos are not in a database dump.** Storage objects live separately. Copy the bucket as well, or accept that photos can be lost; the records still list them.
- **Minimum for a pilot on any plan:** a weekly `pg_dump` by the owner, stored encrypted outside Supabase:
  - Command: `pg_dump --no-owner --format=custom "$DB_URL" > mr-YYYY-MM-DD.dump`
  - Plus the CSV exports from the audit page.
- **Restore test:** restore the latest dump into a scratch Supabase project once before the pilot starts, and once a month.
  - The procedure was rehearsed on the local stack (`scripts/local-stack/upgrade-test.sh`): the dump restores with the same row counts.
  - **No restore has been done on the hosted project.**

## Incident response

1. **Detect:** health check failure, a staff report, or an unexpected audit entry.
2. **Contain:**
   - Safety: mark affected items unavailable.
   - Security: rotate the Supabase anon key, `RATE_LIMIT_SECRET` and the Anthropic key, and revoke sessions in Supabase Auth.
   - Outage: staff switch to the paper process.
3. **Assess:** what data, which users, and when. Use the audit trail and Supabase logs.
4. **Notify:** the organization lead within 24 hours, and affected people as required by law and the organization's policy.
5. **Recover:** fix, redeploy (`DEPLOYMENT.md`), and restore from backup if data was lost.
6. **Review:** write a blameless note: timeline, cause, fix, prevention.

## Disaster recovery

| Failure | Recovery | Target |
|---|---|---|
| Bad deploy | Promote the previous deployment in Vercel (instant) | minutes |
| Bad migration | Apply the migration's rollback note; if data changed, restore the last backup | hours |
| Supabase project lost | New project; apply migrations; restore the latest dump; update the environment variables; redeploy | 1 day, with up to 1 week of data loss on the weekly-dump minimum |
| Vercel unavailable | Deploy the same build to another Node host (`npm run build && npm start`) | 1 day |

The demo and the public information pages work without the database, so the organization's staff can still explain the service during an outage.
