# Database migrations: production rollout, verification and rollback

**Production today:** 0001–0004.

**This release adds:**

| Migration | What it does |
|---|---|
| 0005 | private photos |
| 0006 | shared rate limiter |
| 0007 | safety hardening |
| 0008 | pilot metrics |
| 0009 | accepted equipment |
| 0010 | admin two-step verification, invitations, website check, metric completeness |

Migration files are never edited once applied anywhere. Changes go in a new numbered file.

## Tested (local real-server stack; see `STAGING.md`)

- Fresh 0001→0010.
- Upgrade from a populated 0004 database.
- `pg_dump` restore.
- Rollback 0010→0005 back to a schema identical to 0004, then forward again.

None of this has been run on hosted staging or production yet.

## Production rollout order

**Do not start without explicit authorization from the owner.**

1. **Hosted staging passes first.** Complete `STAGING.md` part B.
2. **Announce a short window.** The public site keeps working throughout; coordinators should pause for about 15 minutes.
3. **Back up.**
   - If on a paid plan, take a Supabase dashboard backup.
   - Always run:
     ```
     pg_dump --no-owner --format=custom "$PROD_DB_URL" > mr-prod-before-0005.dump
     ```
   - Store the dump encrypted, outside Supabase.
   - Storage objects (photos) are **not** inside the dump. List them, and copy them if the plan allows:
     ```
     select count(*), sum((metadata->>'size')::bigint) from storage.objects where bucket_id = 'equipment-photos';
     ```
4. **Record the "before" counts** with the verification queries below.
5. **Two-step verification first.** Deploy app code that includes the enrolment screens. That is this release, but keep 0010 back at first. Ask every organization administrator and the platform administrator to enrol in Account → Settings. Enrolment works without 0010.
6. **Apply 0005–0009 in order** in the SQL editor. After each one, run its check:

   | Migration | Check |
   |---|---|
   | 0005 | `select public from storage.buckets where id='equipment-photos'` → `false` |
   | 0006 | Insert the rate-limit secret, then `/api/health` shows `functioning: true` |
   | 0007 | `select count(*) from pg_trigger where tgname in ('mr_equipment_stale','mr_request_stale','mr_proposal_reviewer')` → 3 |
   | 0008 | `select public.mr_pilot_metrics(...)` as a member works |
   | 0009 | `select count(*) from organizations where array_length(accepted_equipment,1) = 6` = all existing organizations |

7. **Deploy the app** to production by promoting the verified preview build.
8. **Once administrators have enrolled, apply 0010.** Emergency switch, if someone is blocked before they can enrol:
   ```
   update public.security_settings set require_mfa_org_admin = false where id = 1;
   ```
9. **Verify.** Re-run the verification queries; counts must match step 4. Then do one coordinator flow on a `TEST-` record and delete it afterwards.
10. **Watch the logs for 24 hours.** See the events in `OPERATIONS.md`.

## Verification queries (run before and after)

```sql
select 'organizations' t, count(*) from public.organizations
union all select 'memberships', count(*) from public.memberships
union all select 'equipment', count(*) from public.equipment
union all select 'requests', count(*) from public.requests
union all select 'handoffs', count(*) from public.handoffs
union all select 'proposed_matches', count(*) from public.proposed_matches
union all select 'audit_events', count(*) from public.audit_events
union all select 'equipment_photos', count(*) from public.equipment_photos
union all select 'auth.users', count(*) from auth.users;

-- no client-callable internal helpers
select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname like '\_mr\_%'
  and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'));   -- expect 0 rows

-- visitors can execute only the public read functions
select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute') order by 1;
-- expect: mr_photo_is_public, mr_photo_readable, mr_public_listings, mr_public_organizations, mr_public_stats, mr_rate_hit

-- every public table has RLS on
select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;   -- expect 0 rows
```

## Rollback

| Situation | Action |
|---|---|
| App problem only | Promote the previous Vercel deployment. Migrations 0005–0010 are compatible with the old app, except that the old app reads photos through public URLs, which stop working after 0005. If that matters, also roll back 0005. |
| A migration misbehaves | Run `supabase/rollback/00NN_down.sql`, newest first. Each file states what is lost: pending invitations (0010), accepted-equipment choices (0009), reviewer ids (0007). 0007's and 0005's rollbacks are **safety and privacy regressions**, so use them only deliberately. |
| Data damaged | Restore `mr-prod-before-0005.dump` into a new project, or with `pg_restore --clean` after a second dump of the damaged state. This loses changes made since the backup. |

Irreversible parts: none of 0005–0010 deletes existing rows. Their rollbacks drop only data those migrations themselves introduced.
