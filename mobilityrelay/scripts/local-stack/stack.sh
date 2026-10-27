#!/usr/bin/env bash
# Local Supabase-equivalent stack for integration testing (NOT hosted staging).
#
# Components are Supabase's own open-source servers:
#   PostgreSQL 16, Supabase Auth (GoTrue) release binary, PostgREST 12,
#   Supabase Storage API (file backend), plus a small path-routing gateway
#   and a mail catcher. Everything binds to 127.0.0.1.
#
# Usage: SB=/opt/sb scripts/local-stack/stack.sh start|stop|reset
#   SB must contain: gotrue-bin/auth, postgrest, storage/ (built), see
#   docs/STAGING.md for how they were obtained.
# Writes connection values to $SB/env (local-only test keys, not secrets).
set -euo pipefail
SB=${SB:-/opt/sb}
HERE=$(cd "$(dirname "$0")" && pwd)
APP=$(cd "$HERE/../.." && pwd)
PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}
DATA=$SB/pgdata
JWT_SECRET=local-stack-jwt-secret-not-for-production-0123456789
LOG=$SB/logs
mkdir -p "$LOG" && chmod 777 "$LOG"

pg() { PGOPTIONS="-c client_min_messages=warning" psql -v ON_ERROR_STOP=1 -q -h 127.0.0.1 -p 54322 -U postgres -d postgres "$@"; }

stop() {
  # stop by port: the services run in background subshells
  for port in 54321 2500 2501 9999 3000 5000 5001; do fuser -k -TERM "$port/tcp" >/dev/null 2>&1 || true; done
  rm -f "$SB"/*.pid; sleep 1
  [ -d "$DATA" ] && su postgres -c "$PGBIN/pg_ctl -D $DATA -m fast stop" >/dev/null 2>&1 || true
}

wait_http() { for _ in $(seq 1 60); do curl -s -o /dev/null "$1" && return 0; sleep 0.5; done; echo "timeout waiting for $1"; tail -20 "$2"; exit 1; }

start() {
  # migrations: "all" (default) applies 0001..0009; a number N applies 0001..N (upgrade tests)
  local upto=${MIGRATE_TO:-9999}
  if [ ! -d "$DATA" ]; then
    mkdir -p "$DATA" && chown postgres "$DATA"
    su postgres -c "$PGBIN/initdb -D $DATA -U postgres --auth=trust" >/dev/null
    echo "port = 54322" >> "$DATA/postgresql.conf"
    echo "listen_addresses = '127.0.0.1'" >> "$DATA/postgresql.conf"
    echo "max_connections = 200" >> "$DATA/postgresql.conf"
    FRESH=1
  fi
  # idempotent: reuse a server that is already accepting connections
  pg -c 'select 1' >/dev/null 2>&1 || su postgres -c "$PGBIN/pg_ctl -D $DATA -l $LOG/postgres.log start" >/dev/null
  for _ in $(seq 1 30); do pg -c 'select 1' >/dev/null 2>&1 && break; sleep 0.3; done
  [ "${FRESH:-}" = 1 ] && pg -f "$HERE/roles.sql"

  eval "$(node "$HERE/jwt.mjs" "$JWT_SECRET")"
  cat > "$SB/env" <<ENV
SUPABASE_URL=http://127.0.0.1:54321
ANON_KEY=$ANON_KEY
SERVICE_KEY=$SERVICE_KEY
JWT_SECRET=$JWT_SECRET
DB_URL=postgres://postgres@127.0.0.1:54322/postgres
MAIL_URL=http://127.0.0.1:2501
ENV

  (cd "$HERE" && nohup node mail.mjs >"$LOG/mail.log" 2>&1 & echo $! >"$SB/mail.pid")

  # Supabase Auth (runs its own migrations into schema auth)
  ( cd "$SB/gotrue-bin" && \
    GOTRUE_DB_DRIVER=postgres DATABASE_URL="postgres://supabase_auth_admin:auth-admin-local@127.0.0.1:54322/postgres?search_path=auth&sslmode=disable" \
    GOTRUE_API_HOST=127.0.0.1 PORT=9999 API_EXTERNAL_URL=http://127.0.0.1:54321/auth/v1 \
    GOTRUE_SITE_URL=${SITE_URL:-http://localhost:3311} GOTRUE_URI_ALLOW_LIST="${SITE_URL:-http://localhost:3311}/**" \
    GOTRUE_JWT_SECRET=$JWT_SECRET GOTRUE_JWT_EXP=${JWT_EXP:-3600} GOTRUE_JWT_AUD=authenticated GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated GOTRUE_JWT_ADMIN_ROLES=service_role \
    GOTRUE_DISABLE_SIGNUP=false GOTRUE_EXTERNAL_EMAIL_ENABLED=true GOTRUE_MAILER_AUTOCONFIRM=false GOTRUE_MAILER_SECURE_EMAIL_CHANGE_ENABLED=true \
    GOTRUE_SMTP_HOST=127.0.0.1 GOTRUE_SMTP_PORT=2500 GOTRUE_SMTP_ADMIN_EMAIL=no-reply@mobilityrelay.test GOTRUE_SMTP_SENDER_NAME=MobilityRelay \
    GOTRUE_MAILER_URLPATHS_CONFIRMATION=/auth/v1/verify GOTRUE_MAILER_URLPATHS_RECOVERY=/auth/v1/verify GOTRUE_MAILER_URLPATHS_INVITE=/auth/v1/verify GOTRUE_MAILER_URLPATHS_EMAIL_CHANGE=/auth/v1/verify \
    GOTRUE_RATE_LIMIT_EMAIL_SENT=1000 GOTRUE_SECURITY_REFRESH_TOKEN_ROTATION_ENABLED=true \
    GOTRUE_MFA_TOTP_ENROLL_ENABLED=true GOTRUE_MFA_TOTP_VERIFY_ENABLED=true GOTRUE_MFA_MAX_ENROLLED_FACTORS=10 \
    GOTRUE_LOG_LEVEL=info nohup ./auth >"$LOG/gotrue.log" 2>&1 & echo $! >"$SB/gotrue.pid" )
  wait_http http://127.0.0.1:9999/health "$LOG/gotrue.log"

  # Storage API (runs its migrations into schema storage; file backend)
  mkdir -p "$SB/storage-data"
  ( cd "$SB/storage" && SERVER_HOST=127.0.0.1 SERVER_PORT=5000 SERVER_ADMIN_PORT=5001 SERVER_REGION=local \
    AUTH_JWT_SECRET=$JWT_SECRET AUTH_JWT_ALGORITHM=HS256 ANON_KEY=$ANON_KEY SERVICE_KEY=$SERVICE_KEY \
    DATABASE_URL=postgresql://postgres@127.0.0.1:54322/postgres DB_INSTALL_ROLES=false DB_ANON_ROLE=anon DB_SERVICE_ROLE=service_role DB_AUTHENTICATED_ROLE=authenticated DB_SUPER_USER=postgres \
    STORAGE_BACKEND=file STORAGE_FILE_BACKEND_PATH=$SB/storage-data TENANT_ID=stub IS_MULTITENANT=false \
    UPLOAD_FILE_SIZE_LIMIT=52428800 UPLOAD_SIGNED_URL_EXPIRATION_TIME=60 IMAGE_TRANSFORMATION_ENABLED=false \
    REQUEST_ALLOW_X_FORWARDED_PATH=true PGRST_JWT_SECRET=$JWT_SECRET STORAGE_S3_BUCKET=stub GLOBAL_S3_BUCKET=stub \
    NODE_ENV=production nohup node dist/start/server.js >"$LOG/storage.log" 2>&1 & echo $! >"$SB/storage.pid" )
  wait_http http://127.0.0.1:5000/status "$LOG/storage.log"

  # Grants hosted Supabase gives on the storage schema
  pg -c "grant usage on schema storage to anon, authenticated, service_role; grant all on all tables in schema storage to anon, authenticated, service_role; grant all on all functions in schema storage to anon, authenticated, service_role; grant all on all sequences in schema storage to anon, authenticated, service_role;"

  # Application migrations (after auth and storage schemas exist, as on hosted Supabase)
  for f in "$APP"/supabase/migrations/*.sql; do
    n=$(basename "$f" | cut -c1-4)
    [ "$((10#$n))" -gt "$upto" ] && continue
    done=$(pg -tAc "select 1 from pg_catalog.pg_tables where tablename='mr_local_migrations'" || true)
    [ "$done" = 1 ] || pg -c "create table public.mr_local_migrations(name text primary key, sha256 text not null, applied_at timestamptz default now()); revoke all on public.mr_local_migrations from anon, authenticated; alter table public.mr_local_migrations enable row level security;"
    if [ -z "$(pg -tAc "select 1 from public.mr_local_migrations where name='$(basename "$f")'")" ]; then
      pg -f "$f" && pg -c "insert into public.mr_local_migrations(name, sha256) values ('$(basename "$f")', '$(sha256sum "$f" | cut -c1-64)')"
      echo "applied $(basename "$f")"
    fi
  done

  ( PGRST_DB_URI="postgres://authenticator:authenticator-local@127.0.0.1:54322/postgres" PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon \
    PGRST_JWT_SECRET=$JWT_SECRET PGRST_SERVER_HOST=127.0.0.1 PGRST_SERVER_PORT=3000 PGRST_DB_CHANNEL_ENABLED=true \
    nohup "$SB/postgrest" >"$LOG/postgrest.log" 2>&1 & echo $! >"$SB/postgrest.pid" )
  (cd "$HERE" && nohup node gateway.mjs >"$LOG/gateway.log" 2>&1 & echo $! >"$SB/gateway.pid")
  wait_http http://127.0.0.1:3000/ "$LOG/postgrest.log"
  echo "local stack up: http://127.0.0.1:54321 (env in $SB/env)"
}

case "${1:-}" in
  start) start ;;
  stop) stop ;;
  reset) stop; rm -rf "$DATA" "$SB/storage-data"; start ;;
  *) echo "usage: $0 start|stop|reset"; exit 2 ;;
esac
