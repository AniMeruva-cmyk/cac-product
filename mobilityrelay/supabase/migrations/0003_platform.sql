-- MobilityRelay 0003: public platform (donors, recipients, organizations).
--
-- ADDITIVE ONLY: no table, column or row from 0001/0002 is dropped or rewritten.
--
-- Adds: profiles, platform admins, organization registration and verification,
-- donor-submitted donations with extended specifications and photos,
-- recipient-submitted requests with extended requirements, notifications,
-- privacy-preserving request messages, saved listings, and read-only public
-- discovery functions that expose only approved, available equipment from
-- VERIFIED organizations at approximate locations.

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  home_region text references public.regions(name),
  notify_in_app boolean not null default true,
  notify_email boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);

create or replace function public.mr_is_platform_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid());
$$;

-- Every new auth user gets a profile row.
create or replace function public._mr_on_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name) values (new.id, '') on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists mr_on_new_user on auth.users;
create trigger mr_on_new_user after insert on auth.users for each row execute function public._mr_on_new_user();

-- ---------------------------------------------------------------------------
-- Organizations: registration and verification
-- ---------------------------------------------------------------------------
alter table public.organizations
  add column if not exists description text not null default '' check (char_length(description) <= 600),
  add column if not exists public_address text not null default '' check (char_length(public_address) <= 200),
  add column if not exists lat double precision check (lat between -90 and 90),
  add column if not exists lng double precision check (lng between -180 and 180),
  add column if not exists service_regions text[] not null default '{}',
  add column if not exists website text not null default '' check (website = '' or website ~ '^https://'),
  add column if not exists verification_status text not null default 'unverified' check (verification_status in ('unverified', 'pending', 'verified', 'rejected')),
  add column if not exists verified_at timestamptz,
  add column if not exists accepts_donations boolean not null default true,
  add column if not exists accepts_requests boolean not null default true,
  add column if not exists weights jsonb,
  add column if not exists reservation_days integer not null default 3 check (reservation_days between 1 and 30),
  add column if not exists created_by uuid references auth.users(id) on delete set null;

-- Existing (bootstrapped) organizations keep their data; they start unverified like everyone else.

create table if not exists public.verification_requests (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations(id) on delete cascade,
  submitted_by uuid references auth.users(id) on delete set null,
  submitted_at timestamptz not null default now(),
  evidence text not null check (char_length(evidence) between 20 and 2000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  review_notes text not null default '' check (char_length(review_notes) <= 1000)
);
create unique index if not exists verification_one_pending on public.verification_requests(org_id) where status = 'pending';

-- ---------------------------------------------------------------------------
-- Equipment (donations): extended specifications, donor link, photos
-- ---------------------------------------------------------------------------
alter table public.equipment
  add column if not exists donor_user_id uuid references auth.users(id) on delete set null,
  add column if not exists brand text not null default '' check (char_length(brand) <= 60),
  add column if not exists model text not null default '' check (char_length(model) <= 60),
  add column if not exists seat_depth integer check (seat_depth between 10 and 30),
  add column if not exists overall_width integer check (overall_width between 12 and 40),
  add column if not exists foldable boolean,
  add column if not exists handle_height_min integer check (handle_height_min between 20 and 50),
  add column if not exists handle_height_max integer check (handle_height_max between 20 and 50),
  add column if not exists wheels integer check (wheels between 0 and 4),
  add column if not exists brakes_checked boolean,
  add column if not exists can_deliver boolean not null default false,
  add column if not exists available_from date,
  add column if not exists pickup_address text not null default '' check (char_length(pickup_address) <= 200);
alter table public.equipment drop constraint if exists equipment_handle_range;
alter table public.equipment add constraint equipment_handle_range check (handle_height_min is null or handle_height_max is null or handle_height_min <= handle_height_max);
create index if not exists equipment_donor_idx on public.equipment(donor_user_id);

create table if not exists public.equipment_photos (
  id bigint generated always as identity primary key,
  org_id uuid not null,
  equipment_id text not null,
  path text not null check (char_length(path) between 10 and 300 and path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]+$'),
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (org_id, equipment_id) references public.equipment(org_id, id) on delete cascade
);
create index if not exists equipment_photos_item_idx on public.equipment_photos(org_id, equipment_id);

-- ---------------------------------------------------------------------------
-- Requests: recipient link and extended requirements
-- ---------------------------------------------------------------------------
alter table public.requests
  add column if not exists recipient_user_id uuid references auth.users(id) on delete set null,
  add column if not exists seat_depth integer check (seat_depth between 10 and 30),
  add column if not exists max_overall_width integer check (max_overall_width between 18 and 48),
  add column if not exists needs_foldable boolean not null default false,
  add column if not exists handle_height integer check (handle_height between 20 and 50),
  add column if not exists needs_delivery boolean not null default false,
  add column if not exists max_travel_miles integer check (max_travel_miles between 1 and 200),
  add column if not exists needed_by date,
  add column if not exists prefs jsonb;
create index if not exists requests_recipient_idx on public.requests(recipient_user_id);

alter table public.handoffs add column if not exists override_reason text;

-- ---------------------------------------------------------------------------
-- Notifications, messages, saved listings
-- ---------------------------------------------------------------------------
create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  title text not null check (char_length(title) <= 120),
  body text not null default '' check (char_length(body) <= 400),
  link text not null default '' check (link = '' or link ~ '^/'),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists notifications_user_idx on public.notifications(user_id, created_at desc);

create table if not exists public.request_messages (
  id bigint generated always as identity primary key,
  org_id uuid not null,
  request_id text not null,
  sender_user_id uuid references auth.users(id) on delete set null,
  sender_role text not null check (sender_role in ('recipient', 'coordinator')),
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  foreign key (org_id, request_id) references public.requests(org_id, id) on delete cascade
);
create index if not exists request_messages_idx on public.request_messages(org_id, request_id, created_at);

create table if not exists public.saved_listings (
  user_id uuid not null references auth.users(id) on delete cascade,
  org_id uuid not null,
  equipment_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, org_id, equipment_id),
  foreign key (org_id, equipment_id) references public.equipment(org_id, id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- Row Level Security for the new tables and the new owner-based access paths
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.platform_admins enable row level security;
alter table public.verification_requests enable row level security;
alter table public.equipment_photos enable row level security;
alter table public.notifications enable row level security;
alter table public.request_messages enable row level security;
alter table public.saved_listings enable row level security;

drop policy if exists profiles_self on public.profiles;
create policy profiles_self on public.profiles for select to authenticated using (id = auth.uid());
drop policy if exists admins_self on public.platform_admins;
create policy admins_self on public.platform_admins for select to authenticated using (user_id = auth.uid());
drop policy if exists verif_select on public.verification_requests;
create policy verif_select on public.verification_requests for select to authenticated using (public.mr_is_admin(org_id) or public.mr_is_platform_admin());
drop policy if exists photos_select on public.equipment_photos;
create policy photos_select on public.equipment_photos for select to authenticated using (
  public.mr_is_member(org_id) or uploaded_by = auth.uid());
drop policy if exists notif_self on public.notifications;
create policy notif_self on public.notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists msg_select on public.request_messages;
create policy msg_select on public.request_messages for select to authenticated using (
  public.mr_is_member(org_id) or exists (select 1 from public.requests r where r.org_id = request_messages.org_id and r.id = request_messages.request_id and r.recipient_user_id = auth.uid()));
drop policy if exists saved_self on public.saved_listings;
create policy saved_self on public.saved_listings for select to authenticated using (user_id = auth.uid());

-- Donors see their own donations; recipients their own requests and related handoffs.
drop policy if exists equipment_donor_select on public.equipment;
create policy equipment_donor_select on public.equipment for select to authenticated using (donor_user_id = auth.uid());
drop policy if exists inspections_donor_select on public.inspections;
create policy inspections_donor_select on public.inspections for select to authenticated using (
  exists (select 1 from public.equipment e where e.org_id = inspections.org_id and e.id = inspections.equipment_id and e.donor_user_id = auth.uid()));
drop policy if exists requests_recipient_select on public.requests;
create policy requests_recipient_select on public.requests for select to authenticated using (recipient_user_id = auth.uid());
drop policy if exists handoffs_party_select on public.handoffs;
create policy handoffs_party_select on public.handoffs for select to authenticated using (
  exists (select 1 from public.requests r where r.org_id = handoffs.org_id and r.id = handoffs.request_id and r.recipient_user_id = auth.uid())
  or exists (select 1 from public.equipment e where e.org_id = handoffs.org_id and e.id = handoffs.equipment_id and e.donor_user_id = auth.uid()));

revoke all on public.profiles, public.platform_admins, public.verification_requests, public.equipment_photos,
  public.notifications, public.request_messages, public.saved_listings from anon, authenticated;
grant select on public.profiles, public.platform_admins, public.verification_requests, public.equipment_photos,
  public.notifications, public.request_messages, public.saved_listings to authenticated;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public._mr_require_auth() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '42501'; end if;
end $$;

create or replace function public._mr_notify(p_user uuid, p_kind text, p_title text, p_body text, p_link text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_user is null then return; end if;
  if exists (select 1 from public.profiles p where p.id = p_user and not p.notify_in_app) then return; end if;
  insert into public.notifications (user_id, kind, title, body, link) values (p_user, p_kind, left(p_title, 120), left(coalesce(p_body, ''), 400), coalesce(p_link, ''));
end $$;

create or replace function public._mr_notify_org(p_org uuid, p_kind text, p_title text, p_body text, p_link text) returns void
language sql security definer set search_path = public as $$
  select public._mr_notify(m.user_id, p_kind, p_title, p_body, p_link) from public.memberships m where m.org_id = p_org;
$$;

create or replace function public._mr_require_open_org(p_org uuid, p_purpose text) returns void
language plpgsql stable security definer set search_path = public as $$
declare o public.organizations;
begin
  select * into o from public.organizations where id = p_org;
  if not found then raise exception 'Organization not found'; end if;
  if o.verification_status <> 'verified' then raise exception 'This organization is not verified yet and cannot receive %.', p_purpose; end if;
  if p_purpose = 'donations' and not o.accepts_donations then raise exception 'This organization is not accepting donations right now.'; end if;
  if p_purpose = 'requests' and not o.accepts_requests then raise exception 'This organization is not accepting requests right now.'; end if;
end $$;

create or replace function public._mr_round(x double precision) returns double precision
language sql immutable as $$ select case when x is null then null else round((x * 50)::numeric) / 50 end::double precision $$;  -- 0.02° grid (~1.4 mi)

create or replace function public._mr_check_specs(p jsonb) returns void
language plpgsql immutable as $$
begin
  if coalesce(p->>'brand', '') ~ '[<>]' or coalesce(p->>'model', '') ~ '[<>]' then raise exception 'Brand and model may not contain < or >'; end if;
  if (p->>'handleHeightMin') is not null and (p->>'handleHeightMax') is not null and (p->>'handleHeightMin')::int > (p->>'handleHeightMax')::int then
    raise exception 'Handle height minimum must not exceed the maximum';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Profiles and organizations
-- ---------------------------------------------------------------------------
create or replace function public.mr_update_profile(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._mr_require_auth();
  if coalesce(p->>'displayName', '') ~ '[<>@]' then raise exception 'Display name may not contain < > or @'; end if;
  insert into public.profiles (id) values (auth.uid()) on conflict (id) do nothing;
  update public.profiles set
    display_name = left(trim(coalesce(p->>'displayName', display_name)), 60),
    home_region = case when p ? 'homeRegion' then nullif(p->>'homeRegion', '') else home_region end,
    notify_in_app = coalesce((p->>'notifyInApp')::boolean, notify_in_app),
    notify_email = coalesce((p->>'notifyEmail')::boolean, notify_email),
    updated_at = now()
  where id = auth.uid();
end $$;

create or replace function public.mr_register_organization(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  perform public._mr_require_auth();
  if char_length(trim(coalesce(p->>'name', ''))) < 3 then raise exception 'Enter the organization name'; end if;
  if (select count(*) from public.organizations where created_by = auth.uid()) >= 3 then raise exception 'You can register at most 3 organizations'; end if;
  insert into public.organizations (name, description, public_address, lat, lng, service_regions, website, created_by)
  values (trim(p->>'name'), coalesce(trim(p->>'description'), ''), coalesce(trim(p->>'publicAddress'), ''),
    (p->>'lat')::double precision, (p->>'lng')::double precision,
    coalesce(array(select jsonb_array_elements_text(p->'serviceRegions')), '{}'), coalesce(trim(p->>'website'), ''), auth.uid())
  returning id into v_org;
  insert into public.memberships (org_id, user_id, role) values (v_org, auth.uid(), 'admin');
  perform public._mr_audit(v_org, 'system', v_org::text, 'org.registered', 'Organization registered (unverified)');
  return v_org;
end $$;

create or replace function public.mr_update_org_settings(p_org uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare w jsonb := p->'weights';
begin
  if not public.mr_is_admin(p_org) then raise exception 'Only organization administrators can change settings' using errcode = '42501'; end if;
  if w is not null and jsonb_typeof(w) = 'object' then
    if coalesce((w->>'urgency')::numeric, 120) not between 0 and 1000 or coalesce((w->>'waiting')::numeric, 2) not between 0 and 50
       or coalesce((w->>'mile')::numeric, 1) not between 0 and 50 or coalesce((w->>'seatInch')::numeric, 4) not between 0 and 100
       or coalesce((w->>'preference')::numeric, 15) not between 0 and 200 or coalesce((w->>'deadline')::numeric, 10) not between 0 and 200 then
      raise exception 'Weights are outside the allowed ranges';
    end if;
  end if;
  update public.organizations set
    description = coalesce(left(trim(p->>'description'), 600), description),
    public_address = coalesce(left(trim(p->>'publicAddress'), 200), public_address),
    lat = case when p ? 'lat' then (p->>'lat')::double precision else lat end,
    lng = case when p ? 'lng' then (p->>'lng')::double precision else lng end,
    service_regions = case when p ? 'serviceRegions' then array(select jsonb_array_elements_text(p->'serviceRegions')) else service_regions end,
    website = coalesce(trim(p->>'website'), website),
    accepts_donations = coalesce((p->>'acceptsDonations')::boolean, accepts_donations),
    accepts_requests = coalesce((p->>'acceptsRequests')::boolean, accepts_requests),
    reservation_days = coalesce((p->>'reservationDays')::int, reservation_days),
    weights = case when p ? 'weights' then w else weights end
  where id = p_org;
  perform public._mr_audit(p_org, 'system', p_org::text, 'org.settings', 'Organization settings updated');
end $$;

create or replace function public.mr_request_verification(p_org uuid, p_evidence text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if not public.mr_is_admin(p_org) then raise exception 'Only organization administrators can apply for verification' using errcode = '42501'; end if;
  if (select verification_status from public.organizations where id = p_org) = 'verified' then raise exception 'Already verified'; end if;
  insert into public.verification_requests (org_id, submitted_by, evidence) values (p_org, auth.uid(), trim(p_evidence)) returning id into v;
  update public.organizations set verification_status = 'pending' where id = p_org;
  perform public._mr_audit(p_org, 'system', p_org::text, 'org.verification_requested', 'Verification requested');
  perform public._mr_notify(a.user_id, 'verification', 'Organization verification requested', 'An organization is waiting for review.', '/admin') from public.platform_admins a;
  return v;
end $$;

-- Only platform administrators (people listed in platform_admins) can verify.
create or replace function public.mr_review_verification(p_request bigint, p_decision text, p_notes text) returns void
language plpgsql security definer set search_path = public as $$
declare vr public.verification_requests;
begin
  if not public.mr_is_platform_admin() then raise exception 'Only platform administrators can review verification' using errcode = '42501'; end if;
  if p_decision not in ('approved', 'rejected') then raise exception 'Decision must be approved or rejected'; end if;
  select * into vr from public.verification_requests where id = p_request for update;
  if not found or vr.status <> 'pending' then raise exception 'No pending request with that id'; end if;
  update public.verification_requests set status = p_decision, reviewed_by = auth.uid(), reviewed_at = now(), review_notes = left(coalesce(p_notes, ''), 1000) where id = p_request;
  update public.organizations set verification_status = case when p_decision = 'approved' then 'verified' else 'rejected' end,
    verified_at = case when p_decision = 'approved' then now() else null end where id = vr.org_id;
  perform public._mr_audit(vr.org_id, 'system', vr.org_id::text, 'org.verification_' || p_decision, 'Verification ' || p_decision || ' by platform administrator');
  perform public._mr_notify_org(vr.org_id, 'verification', 'Verification ' || p_decision, coalesce(nullif(p_notes, ''), ''), '/org/settings');
end $$;

create or replace function public.mr_add_member_by_email(p_org uuid, p_email text, p_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.mr_add_member(p_org, p_email, p_role);
end $$;

create or replace function public.mr_remove_member(p_org uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.mr_is_admin(p_org) then raise exception 'Only organization administrators can remove members' using errcode = '42501'; end if;
  if p_user = auth.uid() and (select count(*) from public.memberships where org_id = p_org and role = 'admin') <= 1 then
    raise exception 'An organization needs at least one administrator';
  end if;
  delete from public.memberships where org_id = p_org and user_id = p_user;
  perform public._mr_audit(p_org, 'system', p_org::text, 'member.removed', 'Member removed');
end $$;

-- Members list with emails, visible to that organization's admins only.
create or replace function public.mr_org_members(p_org uuid) returns table (user_id uuid, email text, role text, added_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.mr_is_admin(p_org) then raise exception 'Only organization administrators can view members' using errcode = '42501'; end if;
  return query select m.user_id, u.email::text, m.role::text, m.created_at from public.memberships m join auth.users u on u.id = m.user_id where m.org_id = p_org order by m.created_at;
end $$;

-- ---------------------------------------------------------------------------
-- Donor commands
-- ---------------------------------------------------------------------------
create or replace function public.mr_submit_donation(p_org uuid, p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare v_id text;
begin
  perform public._mr_require_auth();
  perform public._mr_require_open_org(p_org, 'donations');
  perform public._mr_check_specs(p);
  if (select count(*) from public.equipment where donor_user_id = auth.uid() and inspection = 'pending') >= 10 then
    raise exception 'You have 10 donations awaiting inspection. Please wait for review before adding more.';
  end if;
  v_id := public._mr_next_id(p_org, 'EQ', 1000);
  insert into public.equipment (org_id, id, type, description, condition, weight_capacity, seat_width, region, lat, lng, notes,
    inspection, availability, donor_user_id, brand, model, seat_depth, overall_width, foldable, handle_height_min, handle_height_max,
    wheels, can_deliver, available_from, pickup_address)
  values (p_org, v_id, (p->>'type')::public.equipment_type, trim(p->>'description'), (p->>'condition')::public.condition_grade,
    (p->>'weightCapacity')::integer, (p->>'seatWidth')::integer, p->>'region',
    (p->'location'->>'lat')::double precision, (p->'location'->>'lng')::double precision, coalesce(trim(p->>'notes'), ''),
    'pending', 'available', auth.uid(), coalesce(trim(p->>'brand'), ''), coalesce(trim(p->>'model'), ''),
    (p->>'seatDepth')::integer, (p->>'overallWidth')::integer, (p->>'foldable')::boolean,
    (p->>'handleHeightMin')::integer, (p->>'handleHeightMax')::integer, (p->>'wheels')::integer,
    coalesce((p->>'canDeliver')::boolean, false), (p->>'availableFrom')::date, coalesce(trim(p->>'pickupAddress'), ''));
  perform public._mr_audit(p_org, 'equipment', v_id, 'equipment.created', 'Donation ' || v_id || ' submitted by a donor; pending inspection');
  perform public._mr_notify(auth.uid(), 'donation.submitted', 'Donation submitted for inspection', v_id || ' will be reviewed by the organization before anyone can be matched with it.', '/account/donations');
  perform public._mr_notify_org(p_org, 'action.required', 'New donation to inspect', v_id || ' (' || (p->>'type') || ') is waiting for inspection.', '/org/inventory?inspection=pending');
  return v_id;
end $$;

create or replace function public.mr_update_my_donation(p_org uuid, p_id text, p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare e public.equipment;
begin
  perform public._mr_require_auth();
  perform public._mr_check_specs(p);
  select * into e from public.equipment where org_id = p_org and id = p_id for update;
  if not found or e.donor_user_id is distinct from auth.uid() then raise exception 'Donation not found' using errcode = '42501'; end if;
  if e.inspection <> 'pending' or e.availability <> 'available' then raise exception 'This donation was already reviewed. Contact the organization to change it.'; end if;
  update public.equipment set
    type = (p->>'type')::public.equipment_type, description = trim(p->>'description'), condition = (p->>'condition')::public.condition_grade,
    weight_capacity = (p->>'weightCapacity')::integer, seat_width = (p->>'seatWidth')::integer, region = p->>'region',
    brand = coalesce(trim(p->>'brand'), ''), model = coalesce(trim(p->>'model'), ''), seat_depth = (p->>'seatDepth')::integer,
    overall_width = (p->>'overallWidth')::integer, foldable = (p->>'foldable')::boolean, handle_height_min = (p->>'handleHeightMin')::integer,
    handle_height_max = (p->>'handleHeightMax')::integer, wheels = (p->>'wheels')::integer, can_deliver = coalesce((p->>'canDeliver')::boolean, false),
    available_from = (p->>'availableFrom')::date, pickup_address = coalesce(trim(p->>'pickupAddress'), ''), notes = coalesce(trim(p->>'notes'), ''), updated_at = now()
  where org_id = p_org and id = p_id;
  perform public._mr_audit(p_org, 'equipment', p_id, 'equipment.updated', 'Donor edited ' || p_id);
  return p_id;
end $$;

create or replace function public.mr_withdraw_my_donation(p_org uuid, p_id text, p_reason text) returns text
language plpgsql security definer set search_path = public as $$
declare e public.equipment;
begin
  perform public._mr_require_auth();
  select * into e from public.equipment where org_id = p_org and id = p_id for update;
  if not found or e.donor_user_id is distinct from auth.uid() then raise exception 'Donation not found' using errcode = '42501'; end if;
  if e.availability in ('reserved', 'handed_off') then raise exception 'This item is already promised to someone. Contact the organization.'; end if;
  if e.availability = 'withdrawn' then raise exception 'Already withdrawn.'; end if;
  update public.equipment set availability = 'withdrawn', updated_at = now() where org_id = p_org and id = p_id;
  perform public._mr_stale(p_org, p_id, null);
  perform public._mr_audit(p_org, 'equipment', p_id, 'equipment.withdrawn', p_id || ' withdrawn by donor' || coalesce(': ' || nullif(trim(p_reason), ''), ''));
  perform public._mr_notify_org(p_org, 'donation.withdrawn', 'Donation withdrawn', p_id || ' was withdrawn by its donor.', '/org/inventory');
  return p_id;
end $$;

create or replace function public.mr_add_photo(p_org uuid, p_equipment text, p_path text) returns void
language plpgsql security definer set search_path = public as $$
declare e public.equipment;
begin
  perform public._mr_require_auth();
  select * into e from public.equipment where org_id = p_org and id = p_equipment;
  if not found or not (e.donor_user_id = auth.uid() or public.mr_is_member(p_org)) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if split_part(p_path, '/', 1) <> auth.uid()::text then raise exception 'Invalid photo path'; end if;
  if (select count(*) from public.equipment_photos where org_id = p_org and equipment_id = p_equipment) >= 6 then raise exception 'At most 6 photos per item'; end if;
  insert into public.equipment_photos (org_id, equipment_id, path, uploaded_by) values (p_org, p_equipment, p_path, auth.uid());
end $$;

-- ---------------------------------------------------------------------------
-- Recipient commands
-- ---------------------------------------------------------------------------
create or replace function public.mr_submit_request(p_org uuid, p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare v_id text; v_types public.equipment_type[];
begin
  perform public._mr_require_auth();
  perform public._mr_require_open_org(p_org, 'requests');
  perform public._mr_check_request_payload(p);
  if (select count(*) from public.requests where recipient_user_id = auth.uid() and status in ('active', 'reserved')) >= 5 then
    raise exception 'You already have 5 open requests.';
  end if;
  v_types := array(select jsonb_array_elements_text(p->'acceptedTypes'))::public.equipment_type[];
  v_id := public._mr_next_id(p_org, 'RQ', 2000);
  insert into public.requests (org_id, id, pseudonym, accepted_types, weight_requirement, seat_width, urgency, region, status, verification, notes,
    recipient_user_id, seat_depth, max_overall_width, needs_foldable, handle_height, needs_delivery, max_travel_miles, needed_by, prefs)
  values (p_org, v_id, trim(p->>'pseudonym'), v_types, (p->>'weightRequirement')::integer,
    case when v_types && array['Manual wheelchair', 'Transport chair']::public.equipment_type[] then (p->>'seatWidth')::integer else null end,
    (p->>'urgency')::smallint, p->>'region', 'active', 'unverified', coalesce(trim(p->>'notes'), ''),
    auth.uid(), (p->>'seatDepth')::integer, (p->>'maxOverallWidth')::integer, coalesce((p->>'needsFoldable')::boolean, false),
    (p->>'handleHeight')::integer, coalesce((p->>'needsDelivery')::boolean, false), (p->>'maxTravelMiles')::integer, (p->>'neededBy')::date,
    case when jsonb_typeof(p->'prefs') = 'object' then p->'prefs' else null end);
  perform public._mr_audit(p_org, 'request', v_id, 'request.created', 'Request ' || v_id || ' submitted by a recipient; awaiting verification');
  perform public._mr_notify(auth.uid(), 'request.submitted', 'Request received', 'The organization will verify ' || v_id || ' before it can be matched.', '/account/requests');
  perform public._mr_notify_org(p_org, 'action.required', 'New request to verify', v_id || ' is waiting for verification.', '/org/requests?verification=unverified');
  return v_id;
end $$;

create or replace function public.mr_cancel_my_request(p_org uuid, p_id text, p_reason text) returns text
language plpgsql security definer set search_path = public as $$
declare r public.requests;
begin
  perform public._mr_require_auth();
  select * into r from public.requests where org_id = p_org and id = p_id for update;
  if not found or r.recipient_user_id is distinct from auth.uid() then raise exception 'Request not found' using errcode = '42501'; end if;
  if r.status <> 'active' then raise exception 'This request is %; contact the organization to change it.', r.status; end if;
  update public.requests set status = 'cancelled', updated_at = now() where org_id = p_org and id = p_id;
  perform public._mr_stale(p_org, null, p_id);
  perform public._mr_audit(p_org, 'request', p_id, 'request.cancelled', p_id || ' cancelled by recipient' || coalesce(': ' || nullif(trim(p_reason), ''), ''));
  perform public._mr_notify_org(p_org, 'request.cancelled', 'Request cancelled', p_id || ' was cancelled by the recipient.', '/org/requests');
  return p_id;
end $$;

create or replace function public.mr_send_message(p_org uuid, p_request text, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare r public.requests; v_role text;
begin
  perform public._mr_require_auth();
  select * into r from public.requests where org_id = p_org and id = p_request;
  if not found then raise exception 'Request not found'; end if;
  if r.recipient_user_id = auth.uid() then v_role := 'recipient';
  elsif public.mr_is_member(p_org) then v_role := 'coordinator';
  else raise exception 'Not allowed' using errcode = '42501'; end if;
  if char_length(trim(coalesce(p_body, ''))) = 0 then raise exception 'Message is empty'; end if;
  if (select count(*) from public.request_messages where sender_user_id = auth.uid() and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Too many messages. Please wait a few minutes.';
  end if;
  insert into public.request_messages (org_id, request_id, sender_user_id, sender_role, body) values (p_org, p_request, auth.uid(), v_role, left(trim(p_body), 1000));
  if v_role = 'recipient' then
    perform public._mr_notify_org(p_org, 'message', 'New message about ' || p_request, 'A recipient sent a message.', '/org/requests?id=' || p_request);
  else
    perform public._mr_notify(r.recipient_user_id, 'message', 'New message about your request', 'The organization replied about ' || p_request || '.', '/account/requests');
  end if;
end $$;

create or replace function public.mr_toggle_saved(p_org uuid, p_equipment text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform public._mr_require_auth();
  if exists (select 1 from public.saved_listings where user_id = auth.uid() and org_id = p_org and equipment_id = p_equipment) then
    delete from public.saved_listings where user_id = auth.uid() and org_id = p_org and equipment_id = p_equipment;
    return false;
  end if;
  if (select count(*) from public.saved_listings where user_id = auth.uid()) >= 100 then raise exception 'Saved list is full'; end if;
  insert into public.saved_listings (user_id, org_id, equipment_id) values (auth.uid(), p_org, p_equipment);
  return true;
end $$;

create or replace function public.mr_mark_notifications_read(p_ids bigint[]) returns void
language sql security definer set search_path = public as $$
  update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids));
$$;

-- Account deletion: removes personal data the user controls, closes their open
-- items, detaches their identity from records an organization must keep for
-- its audit trail, then deletes the auth account.
create or replace function public.mr_delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
declare v uuid := auth.uid();
begin
  perform public._mr_require_auth();
  if exists (select 1 from public.memberships where user_id = v and role = 'admin') then
    raise exception 'Transfer or remove your organization administrator role before deleting your account.';
  end if;
  update public.requests set status = 'cancelled', updated_at = now() where recipient_user_id = v and status = 'active';
  update public.equipment set availability = 'withdrawn', updated_at = now() where donor_user_id = v and availability in ('available', 'unavailable') and inspection <> 'approved';
  update public.requests set recipient_user_id = null where recipient_user_id = v;
  update public.equipment set donor_user_id = null, pickup_address = '' where donor_user_id = v;
  delete from public.saved_listings where user_id = v;
  delete from public.notifications where user_id = v;
  delete from public.memberships where user_id = v;
  delete from public.profiles where id = v;
  delete from auth.users where id = v;
end $$;

-- ---------------------------------------------------------------------------
-- Notification triggers for coordinator actions (no edits to 0002 functions)
-- ---------------------------------------------------------------------------
create or replace function public._mr_equipment_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.donor_user_id is not null and new.inspection is distinct from old.inspection then
    if new.inspection = 'approved' then
      perform public._mr_notify(new.donor_user_id, 'donation.approved', 'Your donation passed inspection', new.id || ' is now available for matching.', '/account/donations');
    elsif new.inspection = 'rejected' then
      perform public._mr_notify(new.donor_user_id, 'donation.rejected', 'Your donation was not accepted', new.id || ' did not pass inspection. The organization recorded a reason.', '/account/donations');
    end if;
  end if;
  if new.donor_user_id is not null and new.availability is distinct from old.availability and new.availability = 'handed_off' then
    perform public._mr_notify(new.donor_user_id, 'donation.handed_off', 'Your donation was handed off', new.id || ' reached a recipient. Thank you.', '/account/donations');
  end if;
  return new;
end $$;
drop trigger if exists mr_equipment_notify on public.equipment;
create trigger mr_equipment_notify after update on public.equipment for each row execute function public._mr_equipment_notify();

create or replace function public._mr_request_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.recipient_user_id is null then return new; end if;
  if new.verification is distinct from old.verification and new.verification = 'verified' then
    perform public._mr_notify(new.recipient_user_id, 'request.verified', 'Request verified', new.id || ' is now included in matching.', '/account/requests');
  elsif new.status is distinct from old.status and new.status in ('fulfilled', 'closed') then
    perform public._mr_notify(new.recipient_user_id, 'request.status', 'Request ' || new.status, new.id || ' is now ' || new.status || '.', '/account/requests');
  elsif new.status is distinct from old.status and new.status = 'cancelled' and old.status = 'active' then
    perform public._mr_notify(new.recipient_user_id, 'request.status', 'Request cancelled', new.id || ' was cancelled.', '/account/requests');
  end if;
  return new;
end $$;
drop trigger if exists mr_request_notify on public.requests;
create trigger mr_request_notify after update on public.requests for each row execute function public._mr_request_notify();

create or replace function public._mr_handoff_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  select recipient_user_id into v_user from public.requests where org_id = new.org_id and id = new.request_id;
  if v_user is null then return new; end if;
  if tg_op = 'INSERT' then
    perform public._mr_notify(v_user, 'match.suggested', 'Equipment set aside for you', 'A coordinator approved a match for ' || new.request_id || '. They will arrange pickup or delivery.', '/account/requests');
  elsif new.status is distinct from old.status then
    if new.status = 'reserved' then
      perform public._mr_notify(v_user, 'reservation.confirmed', 'Pickup scheduled', 'Your equipment is held until ' || to_char(new.reserved_until, 'Mon DD') || '. ' || coalesce(new.pickup_note, ''), '/account/requests');
    elsif new.status in ('cancelled', 'expired') then
      perform public._mr_notify(v_user, 'reservation.canceled', 'Reservation ' || new.status, 'The hold for ' || new.request_id || ' ended. Your request stays on the waiting list.', '/account/requests');
    elsif new.status = 'handed_off' then
      perform public._mr_notify(v_user, 'handoff', 'Handoff recorded', 'The organization recorded the handoff for ' || new.request_id || '.', '/account/requests');
    end if;
  end if;
  return new;
end $$;
drop trigger if exists mr_handoff_notify on public.handoffs;
create trigger mr_handoff_notify after insert or update on public.handoffs for each row execute function public._mr_handoff_notify();

-- ---------------------------------------------------------------------------
-- Read APIs for signed-in users (their own data only)
-- ---------------------------------------------------------------------------
create or replace function public.mr_my_requests() returns table (
  org_id uuid, org_name text, id text, accepted_types text[], weight_requirement int, seat_width int, urgency int, region text,
  status text, verification text, submitted_at timestamptz, needs_delivery boolean, max_travel_miles int,
  handoff_id text, handoff_status text, reserved_until timestamptz, pickup_note text, item_type text, item_description text, org_public_address text)
language sql stable security definer set search_path = public as $$
  select r.org_id, o.name, r.id, r.accepted_types::text[], r.weight_requirement, r.seat_width, r.urgency, r.region, r.status::text, r.verification::text,
    r.submitted_at, r.needs_delivery, r.max_travel_miles,
    h.id, h.status::text, h.reserved_until, h.pickup_note, e.type::text, e.description, o.public_address
  from public.requests r
  join public.organizations o on o.id = r.org_id
  left join lateral (select * from public.handoffs h2 where h2.org_id = r.org_id and h2.request_id = r.id order by h2.created_at desc limit 1) h on true
  left join public.equipment e on e.org_id = h.org_id and e.id = h.equipment_id
  where r.recipient_user_id = auth.uid()
  order by r.submitted_at desc;
$$;

create or replace function public.mr_my_donations() returns table (
  org_id uuid, org_name text, id text, type text, brand text, model text, description text, condition text, inspection text, availability text,
  received_at timestamptz, last_inspection_note text, handoff_status text)
language sql stable security definer set search_path = public as $$
  select e.org_id, o.name, e.id, e.type::text, e.brand, e.model, e.description, e.condition::text, e.inspection::text, e.availability::text, e.received_at,
    (select i.notes from public.inspections i where i.org_id = e.org_id and i.equipment_id = e.id order by i.at desc limit 1),
    (select h.status::text from public.handoffs h where h.org_id = e.org_id and h.equipment_id = e.id order by h.created_at desc limit 1)
  from public.equipment e join public.organizations o on o.id = e.org_id
  where e.donor_user_id = auth.uid()
  order by e.received_at desc;
$$;

-- ---------------------------------------------------------------------------
-- Public discovery (anon + authenticated). Read-only, verified orgs only,
-- approximate locations only. Never returns donor or recipient identities.
-- ---------------------------------------------------------------------------
create or replace function public.mr_public_listings(
  p_type text default null, p_lat double precision default null, p_lng double precision default null, p_radius_miles double precision default null,
  p_min_capacity int default null, p_seat_width int default null, p_seat_depth int default null, p_handle_height int default null,
  p_min_condition text default null, p_foldable boolean default null, p_delivery boolean default null, p_org uuid default null,
  p_query text default null, p_sort text default 'recent', p_limit int default 24, p_offset int default 0)
returns table (
  org_id uuid, org_name text, id text, type text, brand text, model text, description text, condition text, weight_capacity int,
  seat_width int, seat_depth int, overall_width int, foldable boolean, handle_height_min int, handle_height_max int, wheels int,
  can_deliver boolean, region text, approx_lat double precision, approx_lng double precision, received_at timestamptz,
  available_from date, photo_paths text[], distance_miles double precision, total_count bigint)
language sql stable security definer set search_path = public as $$
  with base as (
    select e.*, o.name as oname,
      public._mr_round(coalesce(e.lat, rg.lat)) as alat, public._mr_round(coalesce(e.lng, rg.lng)) as alng
    from public.equipment e
    join public.organizations o on o.id = e.org_id and o.verification_status = 'verified'
    join public.regions rg on rg.name = e.region
    where e.inspection = 'approved' and e.availability = 'available'
      and (p_type is null or e.type::text = p_type)
      and (p_org is null or e.org_id = p_org)
      and (p_min_capacity is null or e.weight_capacity >= p_min_capacity)
      and (p_seat_width is null or (e.seat_width is not null and abs(e.seat_width - p_seat_width) <= 1))
      and (p_seat_depth is null or (e.seat_depth is not null and abs(e.seat_depth - p_seat_depth) <= 2))
      and (p_handle_height is null or (e.handle_height_min <= p_handle_height and e.handle_height_max >= p_handle_height))
      and (p_min_condition is null or (case e.condition::text when 'Like new' then 3 when 'Good' then 2 when 'Fair' then 1 else 0 end)
           >= (case p_min_condition when 'Like new' then 3 when 'Good' then 2 when 'Fair' then 1 else 0 end))
      and (p_foldable is null or e.foldable = p_foldable)
      and (p_delivery is null or e.can_deliver = p_delivery)
      and (p_query is null or (e.type::text || ' ' || e.brand || ' ' || e.model || ' ' || e.description || ' ' || e.region) ilike '%' || left(p_query, 60) || '%')
  ), scored as (
    select b.*, case when p_lat is null or p_lng is null then null else public._mr_miles(p_lat, p_lng, b.alat, b.alng) end as dmi from base b
  ), filtered as (
    select s.* from scored s where p_radius_miles is null or s.dmi is null or s.dmi <= p_radius_miles
  )
  select f.org_id, f.oname, f.id, f.type::text, f.brand, f.model, f.description, f.condition::text, f.weight_capacity, f.seat_width, f.seat_depth,
    f.overall_width, f.foldable, f.handle_height_min, f.handle_height_max, f.wheels, f.can_deliver, f.region, f.alat, f.alng, f.received_at,
    f.available_from,
    coalesce((select array_agg(ph.path order by ph.id) from public.equipment_photos ph where ph.org_id = f.org_id and ph.equipment_id = f.id), '{}'),
    f.dmi, count(*) over ()
  from filtered f
  order by
    case when p_sort = 'distance' then f.dmi end asc nulls last,
    case when p_sort = 'available' then coalesce(f.available_from, f.received_at::date) end asc,
    case when p_sort = 'capacity' then f.weight_capacity end desc,
    f.received_at desc, f.id
  limit least(greatest(coalesce(p_limit, 24), 1), 100) offset greatest(coalesce(p_offset, 0), 0);
$$;

create or replace function public.mr_public_organizations() returns table (
  id uuid, name text, description text, public_address text, lat double precision, lng double precision, service_regions text[],
  website text, available_items bigint, accepts_donations boolean, accepts_requests boolean)
language sql stable security definer set search_path = public as $$
  select o.id, o.name, o.description, o.public_address, o.lat, o.lng, o.service_regions, o.website,
    (select count(*) from public.equipment e where e.org_id = o.id and e.inspection = 'approved' and e.availability = 'available'),
    o.accepts_donations, o.accepts_requests
  from public.organizations o where o.verification_status = 'verified' and not o.is_demo order by o.name;
$$;

-- Honest platform totals (real records only).
create or replace function public.mr_public_stats() returns table (verified_orgs bigint, available_items bigint, completed_handoffs bigint)
language sql stable security definer set search_path = public as $$
  select (select count(*) from public.organizations where verification_status = 'verified'),
    (select count(*) from public.equipment e join public.organizations o on o.id = e.org_id and o.verification_status = 'verified' where e.inspection = 'approved' and e.availability = 'available'),
    (select count(*) from public.handoffs h join public.organizations o on o.id = h.org_id and o.verification_status = 'verified' where h.status = 'completed');
$$;

-- Platform-admin queue
create or replace function public.mr_pending_verifications() returns table (request_id bigint, org_id uuid, org_name text, website text, public_address text, evidence text, submitted_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.mr_is_platform_admin() then raise exception 'Only platform administrators' using errcode = '42501'; end if;
  return query select v.id, o.id, o.name, o.website, o.public_address, v.evidence, v.submitted_at from public.verification_requests v join public.organizations o on o.id = v.org_id where v.status = 'pending' order by v.submitted_at;
end $$;

-- ---------------------------------------------------------------------------
-- Coordinator: extended specs / requirements on existing records
-- ---------------------------------------------------------------------------
create or replace function public.mr_set_equipment_specs(p_org uuid, p_id text, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare e public.equipment; v_changed boolean;
begin
  perform public._mr_require_member(p_org);
  perform public._mr_check_specs(p);
  select * into e from public.equipment where org_id = p_org and id = p_id for update;
  if not found then raise exception 'Equipment % not found', p_id; end if;
  if e.availability in ('reserved', 'handed_off', 'withdrawn') then raise exception '% cannot be edited now.', p_id; end if;
  v_changed := e.seat_depth is distinct from (p->>'seatDepth')::int or e.overall_width is distinct from (p->>'overallWidth')::int
    or e.foldable is distinct from (p->>'foldable')::boolean or e.handle_height_min is distinct from (p->>'handleHeightMin')::int
    or e.handle_height_max is distinct from (p->>'handleHeightMax')::int or e.brakes_checked is distinct from (p->>'brakesChecked')::boolean;
  update public.equipment set brand = coalesce(trim(p->>'brand'), brand), model = coalesce(trim(p->>'model'), model),
    seat_depth = (p->>'seatDepth')::int, overall_width = (p->>'overallWidth')::int, foldable = (p->>'foldable')::boolean,
    handle_height_min = (p->>'handleHeightMin')::int, handle_height_max = (p->>'handleHeightMax')::int, wheels = (p->>'wheels')::int,
    brakes_checked = (p->>'brakesChecked')::boolean, can_deliver = coalesce((p->>'canDeliver')::boolean, can_deliver),
    available_from = (p->>'availableFrom')::date, updated_at = now(),
    inspection = case when v_changed and e.inspection = 'approved' then 'pending'::public.inspection_status else e.inspection end
  where org_id = p_org and id = p_id;
  perform public._mr_stale(p_org, p_id, null);
end $$;

create or replace function public.mr_set_request_needs(p_org uuid, p_id text, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare r public.requests;
begin
  perform public._mr_require_member(p_org);
  select * into r from public.requests where org_id = p_org and id = p_id for update;
  if not found then raise exception 'Request % not found', p_id; end if;
  if r.status <> 'active' then raise exception '% is %; only active requests can be edited.', p_id, r.status; end if;
  update public.requests set seat_depth = (p->>'seatDepth')::int, max_overall_width = (p->>'maxOverallWidth')::int,
    needs_foldable = coalesce((p->>'needsFoldable')::boolean, false), handle_height = (p->>'handleHeight')::int,
    needs_delivery = coalesce((p->>'needsDelivery')::boolean, false), max_travel_miles = (p->>'maxTravelMiles')::int,
    needed_by = (p->>'neededBy')::date, prefs = case when jsonb_typeof(p->'prefs') = 'object' then p->'prefs' else null end, updated_at = now()
  where org_id = p_org and id = p_id;
  perform public._mr_stale(p_org, null, p_id);
end $$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.mr_is_member(uuid), public.mr_is_admin(uuid), public.mr_is_platform_admin(),
  public.mr_create_equipment(uuid, jsonb), public.mr_update_equipment(uuid, text, jsonb), public.mr_inspect_equipment(uuid, text, text, text),
  public.mr_reopen_inspection(uuid, text, text), public.mr_set_availability(uuid, text, text, text),
  public.mr_create_request(uuid, jsonb), public.mr_update_request(uuid, text, jsonb), public.mr_verify_request(uuid, text),
  public.mr_set_urgency(uuid, text, integer), public.mr_set_request_status(uuid, text, text, text),
  public.mr_record_match_run(uuid, jsonb), public.mr_approve_proposal(uuid, text), public.mr_reject_proposal(uuid, text, text),
  public.mr_unreject_proposal(uuid, text), public.mr_approve_override(uuid, text, text, text),
  public.mr_reserve_handoff(uuid, text, integer, text), public.mr_hand_off(uuid, text), public.mr_complete_handoff(uuid, text),
  public.mr_cancel_handoff(uuid, text, text), public.mr_expire_due(uuid), public.mr_add_member(uuid, text, text),
  public.mr_update_profile(jsonb), public.mr_register_organization(jsonb), public.mr_update_org_settings(uuid, jsonb),
  public.mr_request_verification(uuid, text), public.mr_review_verification(bigint, text, text), public.mr_add_member_by_email(uuid, text, text),
  public.mr_remove_member(uuid, uuid), public.mr_org_members(uuid),
  public.mr_submit_donation(uuid, jsonb), public.mr_update_my_donation(uuid, text, jsonb), public.mr_withdraw_my_donation(uuid, text, text),
  public.mr_add_photo(uuid, text, text), public.mr_submit_request(uuid, jsonb), public.mr_cancel_my_request(uuid, text, text),
  public.mr_send_message(uuid, text, text), public.mr_toggle_saved(uuid, text), public.mr_mark_notifications_read(bigint[]),
  public.mr_delete_my_account(), public.mr_my_requests(), public.mr_my_donations(), public.mr_pending_verifications(),
  public.mr_set_equipment_specs(uuid, text, jsonb), public.mr_set_request_needs(uuid, text, jsonb)
to authenticated;
grant execute on function public.mr_public_listings(text, double precision, double precision, double precision, int, int, int, int, text, boolean, boolean, uuid, text, text, int, int),
  public.mr_public_organizations(), public.mr_public_stats()
to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Photo storage (Supabase Storage). Skipped automatically where the storage
-- schema does not exist (e.g. local test databases).
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('equipment-photos', 'equipment-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];
    execute 'drop policy if exists mr_photos_insert on storage.objects';
    execute $p$create policy mr_photos_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'equipment-photos' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
    execute 'drop policy if exists mr_photos_delete on storage.objects';
    execute $p$create policy mr_photos_delete on storage.objects for delete to authenticated
      using (bucket_id = 'equipment-photos' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
  end if;
end $$;
