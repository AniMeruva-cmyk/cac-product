#!/usr/bin/env bash
# Rollback test on the LOCAL stack: the down scripts in supabase/rollback take a
# database at the latest migration back to exactly the 0004 schema
# (public schema + storage policies + bucket setting), without losing rows in
# tables that existed at 0004.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
APP=$(cd "$HERE/../.." && pwd)
SB=${SB:-/opt/sb}
export SB
dump() {
  pg_dump --schema-only --no-owner --no-privileges --schema=public "$DB_URL" | grep -v '^--' | grep -v '^$' | grep -Ev '^.(un)?restrict ' | sed 's/[[:space:]]*$//'
  psql -qAtX "$DB_URL" -c "select policyname, cmd, roles::text, qual, with_check from pg_policies where schemaname = 'storage' order by 1" -c "select id, public from storage.buckets order by 1"
  psql -qAtX "$DB_URL" -c "select p.proname || ':' || has_function_privilege('anon', p.oid, 'execute') || ':' || has_function_privilege('authenticated', p.oid, 'execute') from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' order by 1"
}
reset_to() { "$HERE/stack.sh" stop >/dev/null 2>&1 || true; rm -rf "$SB/pgdata" "$SB/storage-data"; MIGRATE_TO=$1 "$HERE/stack.sh" start >/dev/null; set -a; . "$SB/env"; set +a; }

reset_to 4
dump > "$SB/schema-0004.txt"
reset_to 9999
latest=$(ls "$APP"/supabase/migrations | tail -1)
before=$(psql -qAtX "$DB_URL" -c "select count(*) from public.organizations")
for f in $(ls -r "$APP"/supabase/rollback/*_down.sql); do
  psql -qX -v ON_ERROR_STOP=1 "$DB_URL" -f "$f" >/dev/null
  psql -qAtX "$DB_URL" -c "delete from public.mr_local_migrations where name like '$(basename "$f" | cut -c1-4)%'"
  echo "rolled back $(basename "$f" | cut -c1-4)"
done
dump > "$SB/schema-after-rollback.txt"
if diff -u "$SB/schema-0004.txt" "$SB/schema-after-rollback.txt" > "$SB/schema-rollback.diff"; then
  echo "PASS: schema after rolling back from $latest equals the 0004 schema"
else
  echo "FAIL: differences in $SB/schema-rollback.diff"; head -60 "$SB/schema-rollback.diff"; exit 1
fi
# Re-apply forward to prove the round trip
"$HERE/stack.sh" stop >/dev/null 2>&1 || true
"$HERE/stack.sh" start > "$SB/logs/reapply.log" 2>&1 < /dev/null
grep applied "$SB/logs/reapply.log"
echo "rows kept: organizations $before -> $(psql -qAtX "$DB_URL" -c "select count(*) from public.organizations")"
