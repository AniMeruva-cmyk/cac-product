# Operations: monitoring, backups, migrations, incidents, recovery

**Nothing below is confirmed active on the production services** unless it says "verified".

- The hosting (Vercel) and database (Supabase) settings belong to the project owner.
- Each item lists how to turn it on and how to check it.

## Monitoring and error reporting

| What | How | Status |
|---|---|---|
| **Liveness** | `GET /api/health` returns `ok`, whether the database is configured, the rate-limit mode (`shared` / `per-instance`) and whether AI is configured. It reveals no secrets. | Endpoint exists. External uptime check **not configured** (suggest a free uptime monitor every 5 min). |
| **Server errors** | Vercel function logs. API routes log structured JSON warnings (`rate_limit.shared_unavailable`, `ai.budget_exhausted`). | Logs exist on Vercel. Alerting **not configured**. |
| **Database** | Supabase dashboard: API errors, slow queries, auth logs. | Owner to review weekly during a pilot. |
| **Client errors** | None collected, which avoids third-party scripts and personal data. If needed, add a self-hosted collector after a privacy review. | Deliberately absent. |
| **Audit review** | The coordinator workspace audit trail plus CSV export. The organization lead reviews overrides and cancellations weekly. | Available. |

## Database migrations

1. Migrations are numbered and **never edited after they are applied**; changes go in a new file. Applied to the live project so far: 0001–0004 (verified 26 Oct 2026). New on this branch: 0005–0009.
2. **Before applying:**
   - Run `npm test`. The integration tests apply every migration to an embedded PostgreSQL.
   - Take a backup (below).
   - Read each migration's rollback note.
3. **Apply** in order in the Supabase SQL editor, or with the Supabase CLI against a linked project. Record the SHA-256 of each file applied.
4. **After applying:** check `/api/health` and complete one coordinator flow on a test record.

## Backups

- **Supabase:** daily backups are included on paid plans. Point-in-time recovery is an add-on. **The free plan has no automatic backups you can restore yourself.**
  - Status for this project: **unverified**. The owner must check the plan in Supabase → Database → Backups.
- **Minimum for a pilot on any plan:** a weekly `pg_dump` by the owner, stored encrypted outside Supabase:
  - Command: `pg_dump --no-owner --format=custom "$DB_URL" > mr-YYYY-MM-DD.dump`
  - Plus the CSV exports from the audit page.
- **Restore test:** restore the latest dump into a scratch Supabase project once before the pilot starts, and once a month.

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
