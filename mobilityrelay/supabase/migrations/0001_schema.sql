-- MobilityRelay: hosted Organization Workspace schema (Supabase / PostgreSQL 15+)
--
-- Design:
--   * Every business table carries org_id; Row Level Security limits reads to
--     members of that organization.
--   * Clients get SELECT only. Every write goes through SECURITY DEFINER
--     functions in 0002_functions.sql, which check membership, validate input
--     and enforce the state machines. Direct INSERT/UPDATE/DELETE is impossible
--     for the anon and authenticated roles, so state transitions cannot be
--     bypassed from the browser.
--   * Partial unique indexes make double booking impossible even under
--     concurrent requests.
--   * Store only synthetic or minimal data. No diagnoses, contact details or
--     full names. This schema has NOT had a HIPAA assessment.

-- gen_random_uuid() is built into PostgreSQL 13+; no extension needed.

create type public.equipment_type as enum ('Manual wheelchair', 'Transport chair', 'Rollator', 'Walker', 'Knee scooter', 'Shower chair');
create type public.inspection_status as enum ('pending', 'approved', 'rejected');
create type public.availability_status as enum ('available', 'reserved', 'handed_off', 'unavailable', 'withdrawn');
create type public.condition_grade as enum ('Like new', 'Good', 'Fair', 'Poor');
create type public.request_status as enum ('active', 'reserved', 'fulfilled', 'cancelled', 'closed');
create type public.verification_status as enum ('unverified', 'verified');
create type public.proposal_status as enum ('proposed', 'approved', 'rejected', 'stale');
create type public.handoff_status as enum ('approved', 'reserved', 'handed_off', 'completed', 'cancelled', 'expired');
create type public.member_role as enum ('coordinator', 'admin');

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.memberships (
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.member_role not null default 'coordinator',
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index memberships_user_idx on public.memberships(user_id);

-- Reference list of pickup regions (town centroids) used for distance.
create table public.regions (
  name text primary key,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180)
);
insert into public.regions (name, lat, lng) values
  ('Charlotte', 35.2271, -80.8431), ('Matthews', 35.1168, -80.7237), ('Mint Hill', 35.1796, -80.6473),
  ('Monroe', 34.9854, -80.5495), ('Indian Trail', 35.0768, -80.6692), ('Waxhaw', 34.9246, -80.7434),
  ('Pineville', 35.0832, -80.8923), ('Huntersville', 35.4107, -80.8429), ('Concord', 35.4088, -80.5795),
  ('Kannapolis', 35.4874, -80.6217), ('Gastonia', 35.2621, -81.1873), ('Mooresville', 35.5849, -80.8101);

-- Per-organization human-readable id counters (EQ-1001, RQ-2001, ...).
create table public.id_counters (
  org_id uuid not null references public.organizations(id) on delete cascade,
  prefix text not null,
  value integer not null,
  primary key (org_id, prefix)
);

create table public.equipment (
  org_id uuid not null references public.organizations(id) on delete cascade,
  id text not null,
  type public.equipment_type not null,
  description text not null check (char_length(description) between 3 and 200),
  condition public.condition_grade not null,
  weight_capacity integer not null check (weight_capacity between 100 and 700),
  seat_width integer check (seat_width between 12 and 30),
  region text not null references public.regions(name),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  inspection public.inspection_status not null default 'pending',
  availability public.availability_status not null default 'available',
  received_at timestamptz not null default now(),
  notes text not null default '' check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (org_id, id),
  -- Seat width is required for seated equipment and forbidden otherwise.
  constraint equipment_seat_rule check ((type in ('Manual wheelchair', 'Transport chair')) = (seat_width is not null)),
  constraint equipment_latlng_pair check ((lat is null) = (lng is null)),
  -- Something held or handed off must have passed inspection.
  constraint equipment_hold_requires_approval check (availability not in ('reserved', 'handed_off') or inspection = 'approved')
);
create index equipment_match_idx on public.equipment(org_id, inspection, availability);

create table public.inspections (
  org_id uuid not null,
  id text not null,
  equipment_id text not null,
  at timestamptz not null default now(),
  actor_id uuid,
  actor text not null,
  outcome text not null check (outcome in ('approved', 'rejected', 'reopened')),
  notes text not null default '' check (char_length(notes) <= 300),
  primary key (org_id, id),
  foreign key (org_id, equipment_id) references public.equipment(org_id, id) on delete cascade
);
create index inspections_equipment_idx on public.inspections(org_id, equipment_id);

create table public.requests (
  org_id uuid not null references public.organizations(id) on delete cascade,
  id text not null,
  pseudonym text not null check (char_length(pseudonym) between 1 and 12 and pseudonym !~ '@' and pseudonym !~ '[0-9]{3,}'),
  accepted_types public.equipment_type[] not null check (cardinality(accepted_types) between 1 and 6),
  weight_requirement integer not null check (weight_requirement between 40 and 700),
  seat_width integer check (seat_width between 12 and 30),
  urgency smallint not null check (urgency between 1 and 3),
  submitted_at timestamptz not null default now(),
  region text not null references public.regions(name),
  status public.request_status not null default 'active',
  verification public.verification_status not null default 'unverified',
  notes text not null default '' check (char_length(notes) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (org_id, id),
  constraint requests_seat_rule check (
    not (accepted_types && array['Manual wheelchair', 'Transport chair']::public.equipment_type[]) or seat_width is not null
  )
);
create index requests_match_idx on public.requests(org_id, status, verification);

create table public.match_runs (
  org_id uuid not null references public.organizations(id) on delete cascade,
  id text not null,
  seq integer not null,
  at timestamptz not null default now(),
  actor_id uuid,
  actor text not null,
  mode text not null check (mode in ('v2', 'legacy')),
  fill_reward double precision not null,
  ms double precision not null,
  unmatched_request_ids text[] not null default '{}',
  unused_equipment_ids text[] not null default '{}',
  metrics jsonb not null,
  fcfs_metrics jsonb not null,
  primary key (org_id, id),
  unique (org_id, seq)
);

create table public.proposed_matches (
  org_id uuid not null,
  id text not null,
  run_id text not null,
  equipment_id text not null,
  request_id text not null,
  miles double precision not null check (miles >= 0),
  cost jsonb not null,
  status public.proposal_status not null default 'proposed',
  decided_at timestamptz,
  decided_by text,
  primary key (org_id, id),
  foreign key (org_id, run_id) references public.match_runs(org_id, id) on delete cascade,
  foreign key (org_id, equipment_id) references public.equipment(org_id, id) on delete cascade,
  foreign key (org_id, request_id) references public.requests(org_id, id) on delete cascade,
  unique (org_id, run_id, equipment_id),
  unique (org_id, run_id, request_id)
);

create table public.vetoes (
  org_id uuid not null,
  equipment_id text not null,
  request_id text not null,
  at timestamptz not null default now(),
  actor text not null,
  reason text not null check (char_length(reason) between 3 and 300),
  primary key (org_id, equipment_id, request_id),
  foreign key (org_id, equipment_id) references public.equipment(org_id, id) on delete cascade,
  foreign key (org_id, request_id) references public.requests(org_id, id) on delete cascade
);

create table public.handoffs (
  org_id uuid not null,
  id text not null,
  proposal_id text,
  run_id text,
  equipment_id text not null,
  request_id text not null,
  status public.handoff_status not null default 'approved',
  miles double precision not null default 0,
  manual_override boolean not null default false,
  created_at timestamptz not null default now(),
  reserved_until timestamptz,
  pickup_note text not null default '' check (char_length(pickup_note) <= 200),
  history jsonb not null default '[]',
  primary key (org_id, id),
  foreign key (org_id, equipment_id) references public.equipment(org_id, id),
  foreign key (org_id, request_id) references public.requests(org_id, id),
  constraint reserved_needs_window check (status <> 'reserved' or reserved_until is not null)
);
-- Double-booking protection: at most one ACTIVE handoff per item and per request.
create unique index handoffs_one_active_per_item on public.handoffs(org_id, equipment_id) where status in ('approved', 'reserved', 'handed_off');
create unique index handoffs_one_active_per_request on public.handoffs(org_id, request_id) where status in ('approved', 'reserved', 'handed_off');

create table public.reservations (
  org_id uuid not null,
  id bigint generated always as identity primary key,
  handoff_id text not null,
  equipment_id text not null,
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  released_at timestamptz,
  release_reason text,
  foreign key (org_id, handoff_id) references public.handoffs(org_id, id) on delete cascade,
  foreign key (org_id, equipment_id) references public.equipment(org_id, id),
  check (expires_at > starts_at)
);
create unique index reservations_one_open_per_item on public.reservations(org_id, equipment_id) where released_at is null;

create table public.audit_events (
  org_id uuid not null references public.organizations(id) on delete cascade,
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid,
  actor text not null,
  entity text not null check (entity in ('equipment', 'request', 'match_run', 'proposal', 'handoff', 'system')),
  entity_id text not null,
  action text not null,
  summary text not null
);
create index audit_events_org_at_idx on public.audit_events(org_id, at desc);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
create or replace function public.mr_is_member(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.memberships m where m.org_id = p_org and m.user_id = auth.uid());
$$;
create or replace function public.mr_is_admin(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.memberships m where m.org_id = p_org and m.user_id = auth.uid() and m.role = 'admin');
$$;

alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.regions enable row level security;
alter table public.id_counters enable row level security;
alter table public.equipment enable row level security;
alter table public.inspections enable row level security;
alter table public.requests enable row level security;
alter table public.match_runs enable row level security;
alter table public.proposed_matches enable row level security;
alter table public.vetoes enable row level security;
alter table public.handoffs enable row level security;
alter table public.reservations enable row level security;
alter table public.audit_events enable row level security;

create policy org_select on public.organizations for select to authenticated using (public.mr_is_member(id));
create policy membership_select on public.memberships for select to authenticated using (user_id = auth.uid() or public.mr_is_admin(org_id));
create policy regions_select on public.regions for select to authenticated using (true);
create policy equipment_select on public.equipment for select to authenticated using (public.mr_is_member(org_id));
create policy inspections_select on public.inspections for select to authenticated using (public.mr_is_member(org_id));
create policy requests_select on public.requests for select to authenticated using (public.mr_is_member(org_id));
create policy runs_select on public.match_runs for select to authenticated using (public.mr_is_member(org_id));
create policy proposals_select on public.proposed_matches for select to authenticated using (public.mr_is_member(org_id));
create policy vetoes_select on public.vetoes for select to authenticated using (public.mr_is_member(org_id));
create policy handoffs_select on public.handoffs for select to authenticated using (public.mr_is_member(org_id));
create policy reservations_select on public.reservations for select to authenticated using (public.mr_is_member(org_id));
create policy audit_select on public.audit_events for select to authenticated using (public.mr_is_member(org_id));
-- No INSERT / UPDATE / DELETE policies exist: with RLS enabled, those are denied.

revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
revoke all on function public.mr_is_member(uuid) from public, anon;
revoke all on function public.mr_is_admin(uuid) from public, anon;
grant execute on function public.mr_is_member(uuid) to authenticated;
grant execute on function public.mr_is_admin(uuid) to authenticated;
