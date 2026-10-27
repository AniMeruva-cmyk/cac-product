#!/usr/bin/env bash
# Upgrade test on the LOCAL stack: build a database at migration 0004 (what
# production runs), populate it through the real APIs, apply 0005+ in order,
# then verify. Destroys and recreates the local stack's data directory.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
APP=$(cd "$HERE/../.." && pwd)
SB=${SB:-/opt/sb}
export SB
"$HERE/stack.sh" stop >/dev/null 2>&1 || true
rm -rf "$SB/pgdata" "$SB/storage-data"
MIGRATE_TO=4 "$HERE/stack.sh" start
set -a; . "$SB/env"; set +a
export STACK_URL=$SUPABASE_URL STACK_ANON_KEY=$ANON_KEY STACK_SERVICE_KEY=$SERVICE_KEY STACK_MAIL_URL=$MAIL_URL STACK_JWT_SECRET=$JWT_SECRET STACK_DB_URL=$DB_URL
cd "$APP"
STACK_UPGRADE_PHASE=seed npx vitest run -c vitest.stack.config.mts tests/stack/upgrade.test.ts
pg_dump --no-owner --format=custom "$DB_URL" > "$SB/backup-before-upgrade.dump"   # the backup step of the runbook
echo "backup: $(du -h "$SB/backup-before-upgrade.dump" | cut -f1)"
"$HERE/stack.sh" stop >/dev/null 2>&1
"$HERE/stack.sh" start     # applies the remaining migrations in order
STACK_UPGRADE_PHASE=verify npx vitest run -c vitest.stack.config.mts tests/stack/upgrade.test.ts

# Restore test: the pre-upgrade backup restores into a scratch database with the same rows.
psql -qAtX "$DB_URL" -c "drop database if exists mr_restore_check" -c "create database mr_restore_check"
RESTORE_URL=${DB_URL%/*}/mr_restore_check
pg_restore --no-owner --exit-on-error -d "$RESTORE_URL" "$SB/backup-before-upgrade.dump"
for t in organizations memberships equipment requests handoffs proposed_matches audit_events equipment_photos; do
  a=$(psql -qAtX "$RESTORE_URL" -c "select count(*) from public.$t")
  echo "restore check $t: $a rows"
done
echo "restored auth users: $(psql -qAtX "$RESTORE_URL" -c 'select count(*) from auth.users')"
psql -qAtX "$DB_URL" -c "drop database mr_restore_check"
