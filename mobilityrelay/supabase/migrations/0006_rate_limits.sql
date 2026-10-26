-- MobilityRelay 0006: shared rate limiting and AI budgets
--
-- The API routes previously limited requests with an in-memory Map, which
-- resets on every serverless cold start and is not shared between instances.
-- This moves the counters into PostgreSQL so every instance sees the same
-- window.
--
-- Only the server may call mr_rate_hit: it must present a secret that is
-- stored in rate_limit_config (no client can read it) and in the server-only
-- environment variable RATE_LIMIT_SECRET. Without the secret, a visitor could
-- otherwise burn another visitor's quota by calling the function directly.
--
-- Setup (once, in the Supabase SQL editor, with a long random value):
--   insert into public.rate_limit_config (id, secret) values (1, '<random>')
--   on conflict (id) do update set secret = excluded.secret;
-- then set RATE_LIMIT_SECRET to the same value in Vercel (server-only, never
-- NEXT_PUBLIC_).
--
-- Rollback: drop function public.mr_rate_hit; drop table public.rate_limit_hits,
-- public.rate_limit_config. The API falls back to the per-instance limiter.

create table if not exists public.rate_limit_config (
  id smallint primary key check (id = 1),
  secret text not null check (char_length(secret) >= 24)
);

create table if not exists public.rate_limit_hits (
  key text not null check (char_length(key) <= 200),
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (key, window_start)
);
create index if not exists rate_limit_hits_window_idx on public.rate_limit_hits(window_start);

alter table public.rate_limit_config enable row level security;
alter table public.rate_limit_hits enable row level security;
revoke all on public.rate_limit_config, public.rate_limit_hits from public, anon, authenticated;

-- Returns the remaining allowance after this hit (negative = over the limit),
-- or raises if the secret is wrong. Old windows are pruned opportunistically.
create or replace function public.mr_rate_hit(p_secret text, p_key text, p_window_seconds integer, p_limit integer) returns integer
language plpgsql volatile security definer set search_path = public as $$
declare v_start timestamptz; v_hits integer; v_secret text;
begin
  select secret into v_secret from public.rate_limit_config where id = 1;
  if v_secret is null or p_secret is null or p_secret <> v_secret then
    raise exception 'Rate limiter not authorized' using errcode = '42501';
  end if;
  if p_window_seconds not between 1 and 86400 or p_limit not between 1 and 100000 then
    raise exception 'Invalid rate limit parameters';
  end if;
  v_start := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into public.rate_limit_hits (key, window_start, hits) values (left(p_key, 200), v_start, 1)
  on conflict (key, window_start) do update set hits = public.rate_limit_hits.hits + 1
  returning hits into v_hits;
  if random() < 0.01 then
    delete from public.rate_limit_hits where window_start < now() - interval '2 days';
  end if;
  return p_limit - v_hits;
end $$;

revoke all on function public.mr_rate_hit(text, text, integer, integer) from public;
grant execute on function public.mr_rate_hit(text, text, integer, integer) to anon, authenticated;
