-- MobilityRelay 0010: privileged-action security
--
-- 1. Two-step verification (Supabase Auth MFA, TOTP) for privileged actions.
--    The database reads the session's assurance level from the access token
--    (claim "aal": aal1 = password or email link only, aal2 = also a code from
--    an authenticator app). These functions now require aal2:
--      platform administrators: mr_pending_verifications, mr_review_verification
--      organization administrators: adding, inviting, removing staff and
--      changing roles (mr_add_member[_by_email], mr_remove_member,
--      mr_org_invitations, mr_revoke_invitation)
--    Enrolment is self-service in Account > Settings and needs no
--    administrator, so nobody is locked out of their account; they are asked
--    to verify before these specific actions.
--    Rollout: deploy the app (enrolment screens work without this migration),
--    ask every administrator to enrol, THEN apply this migration.
--    Emergency switch (owner, SQL editor), recorded in the audit trail by the
--    operator's own note:
--      update public.security_settings set require_mfa_org_admin = false where id = 1;
--    Lost authenticator: the project owner deletes the factor in Supabase
--    Dashboard > Authentication > Users > (user) > MFA factors; the person
--    enrols again. See docs/OPERATIONS.md.
--
-- 2. Staff invitations instead of silent adds. Before, an administrator of
--    ANY organization (including a just-registered, unverified one) could add
--    an existing account by email, and the different errors for known and
--    unknown emails revealed who has an account. Now:
--      * adding someone creates an invitation they accept or decline;
--      * the response is identical whether or not the email has an account;
--      * an existing member's role can still be changed directly;
--      * the last administrator cannot be removed or demoted.
--
-- 3. Organization websites: 0003 already requires the value to start with
--    https:// (so javascript: and data: addresses were never accepted). This
--    adds a stricter shape check on insert/update of the column: a host name
--    is required and characters such as < > " ' ` and spaces are refused.
--    Existing values are NOT modified; the app also renders only http(s)
--    addresses as links (src/lib/safe-url.ts).
--
-- 4. Pilot metrics report how many handoffs are excluded from the median
--    because a date is missing, instead of silently dropping them.
--
-- Rollback (no data loss; invitations are dropped):
--   re-run the function definitions of mr_add_member (0002),
--   mr_add_member_by_email, mr_remove_member, mr_review_verification,
--   mr_pending_verifications (0003) and mr_pilot_metrics (0008);
--   drop trigger mr_org_website on public.organizations;
--   drop function public.mr_my_invitations, mr_respond_invitation,
--     mr_org_invitations, mr_revoke_invitation, _mr_require_mfa, _mr_aal,
--     _mr_valid_url, _mr_tg_org_website;
--   drop table public.org_invitations, public.security_settings;

-- ---------------------------------------------------------------------------
-- 1. MFA
-- ---------------------------------------------------------------------------
create table if not exists public.security_settings (
  id smallint primary key check (id = 1),
  require_mfa_platform_admin boolean not null default true,
  require_mfa_org_admin boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.security_settings (id) values (1) on conflict (id) do nothing;
alter table public.security_settings enable row level security;
revoke all on public.security_settings from public, anon, authenticated;

create or replace function public._mr_aal() returns text
language sql stable set search_path = public as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal', 'aal1');
$$;

-- Fails closed: a missing settings row means "required".
create or replace function public._mr_require_mfa(p_scope text) returns void
language plpgsql stable security definer set search_path = public as $$
declare v boolean;
begin
  select case when p_scope = 'platform' then s.require_mfa_platform_admin else s.require_mfa_org_admin end
    into v from public.security_settings s where s.id = 1;
  if coalesce(v, true) and public._mr_aal() <> 'aal2' then
    raise exception 'Two-step verification is required for this action. Verify with your authenticator app, then try again.'
      using errcode = '42501', hint = 'mfa_required';
  end if;
end $$;

-- Platform administrators
create or replace function public.mr_pending_verifications() returns table (request_id bigint, org_id uuid, org_name text, website text, public_address text, evidence text, submitted_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.mr_is_platform_admin() then raise exception 'Only platform administrators' using errcode = '42501'; end if;
  perform public._mr_require_mfa('platform');
  return query select v.id, o.id, o.name, o.website, o.public_address, v.evidence, v.submitted_at from public.verification_requests v join public.organizations o on o.id = v.org_id where v.status = 'pending' order by v.submitted_at;
end $$;

create or replace function public.mr_review_verification(p_request bigint, p_decision text, p_notes text) returns void
language plpgsql security definer set search_path = public as $$
declare vr public.verification_requests;
begin
  if not public.mr_is_platform_admin() then raise exception 'Only platform administrators can review verification' using errcode = '42501'; end if;
  perform public._mr_require_mfa('platform');
  if p_decision not in ('approved', 'rejected') then raise exception 'Decision must be approved or rejected'; end if;
  select * into vr from public.verification_requests where id = p_request for update;
  if not found or vr.status <> 'pending' then raise exception 'No pending request with that id'; end if;
  update public.verification_requests set status = p_decision, reviewed_by = auth.uid(), reviewed_at = now(), review_notes = left(coalesce(p_notes, ''), 1000) where id = p_request;
  update public.organizations set verification_status = case when p_decision = 'approved' then 'verified' else 'rejected' end,
    verified_at = case when p_decision = 'approved' then now() else null end where id = vr.org_id;
  perform public._mr_audit(vr.org_id, 'system', vr.org_id::text, 'org.verification_' || p_decision, 'Verification ' || p_decision || ' by platform administrator');
  perform public._mr_notify_org(vr.org_id, 'verification', 'Verification ' || p_decision, coalesce(nullif(p_notes, ''), ''), '/org/settings');
end $$;

-- ---------------------------------------------------------------------------
-- 2. Staff invitations
-- ---------------------------------------------------------------------------
create table if not exists public.org_invitations (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations(id) on delete cascade,
  email text not null check (char_length(email) between 3 and 320),
  role public.member_role not null,
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'revoked')),
  decided_at timestamptz
);
create unique index if not exists org_invitations_one_pending on public.org_invitations (org_id, lower(email)) where status = 'pending';
alter table public.org_invitations enable row level security;
revoke all on public.org_invitations from public, anon, authenticated;

create or replace function public.mr_add_member(p_org uuid, p_email text, p_role text) returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_email text := lower(trim(coalesce(p_email, ''))); v_current public.member_role; v_org text;
begin
  if not public.mr_is_admin(p_org) then raise exception 'Only organization administrators can add members' using errcode = '42501'; end if;
  perform public._mr_require_mfa('org');
  if p_role not in ('coordinator', 'admin') then raise exception 'Invalid role'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter an email address'; end if;
  select id into v_user from auth.users where lower(email) = v_email;
  select role into v_current from public.memberships where org_id = p_org and user_id = v_user;
  if v_user is not null and v_current is not null then
    -- Role change for someone who is already a member.
    if v_current = 'admin' and p_role = 'coordinator'
       and (select count(*) from public.memberships where org_id = p_org and role = 'admin') <= 1 then
      raise exception 'An organization needs at least one administrator';
    end if;
    update public.memberships set role = p_role::public.member_role where org_id = p_org and user_id = v_user;
    perform public._mr_audit(p_org, 'system', p_org::text, 'member.role_changed', 'A member''s role was changed to ' || p_role);
    return;
  end if;
  if (select count(*) from public.org_invitations where org_id = p_org and status = 'pending' and expires_at > now()) >= 50 then
    raise exception 'Too many pending invitations. Revoke some first.';
  end if;
  insert into public.org_invitations (org_id, email, role, invited_by) values (p_org, v_email, p_role::public.member_role, auth.uid())
  on conflict (org_id, lower(email)) where status = 'pending'
  do update set role = excluded.role, invited_by = excluded.invited_by, created_at = now(), expires_at = now() + interval '14 days';
  perform public._mr_audit(p_org, 'system', p_org::text, 'member.invited', 'Invitation sent (' || p_role || ')');
  select name into v_org from public.organizations where id = p_org;
  -- Same outcome whether or not the email has an account: no account enumeration.
  perform public._mr_notify(v_user, 'org.invitation', 'Invitation to join ' || v_org, 'Open your account to accept or decline.', '/account');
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
  perform public._mr_require_mfa('org');
  if (select role from public.memberships where org_id = p_org and user_id = p_user) = 'admin'
     and (select count(*) from public.memberships where org_id = p_org and role = 'admin') <= 1 then
    raise exception 'An organization needs at least one administrator';
  end if;
  delete from public.memberships where org_id = p_org and user_id = p_user;
  perform public._mr_audit(p_org, 'system', p_org::text, 'member.removed', 'Member removed');
end $$;

create or replace function public.mr_org_invitations(p_org uuid) returns table (id bigint, email text, role text, created_at timestamptz, expires_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.mr_is_admin(p_org) then raise exception 'Only organization administrators can view invitations' using errcode = '42501'; end if;
  perform public._mr_require_mfa('org');
  return query select i.id, i.email, i.role::text, i.created_at, i.expires_at from public.org_invitations i
    where i.org_id = p_org and i.status = 'pending' and i.expires_at > now() order by i.created_at desc;
end $$;

create or replace function public.mr_revoke_invitation(p_org uuid, p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.mr_is_admin(p_org) then raise exception 'Only organization administrators can revoke invitations' using errcode = '42501'; end if;
  perform public._mr_require_mfa('org');
  update public.org_invitations set status = 'revoked', decided_at = now() where org_id = p_org and id = p_id and status = 'pending';
  if found then perform public._mr_audit(p_org, 'system', p_org::text, 'member.invitation_revoked', 'Invitation revoked'); end if;
end $$;

-- The signed-in person's own pending invitations (matched on their account email).
create or replace function public.mr_my_invitations() returns table (id bigint, org_id uuid, org_name text, role text, created_at timestamptz, expires_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare v_email text;
begin
  perform public._mr_require_auth();
  select lower(u.email) into v_email from auth.users u where u.id = auth.uid();
  return query select i.id, o.id, o.name, i.role::text, i.created_at, i.expires_at
    from public.org_invitations i join public.organizations o on o.id = i.org_id
    where lower(i.email) = v_email and i.status = 'pending' and i.expires_at > now() order by i.created_at desc;
end $$;

create or replace function public.mr_respond_invitation(p_id bigint, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_email text; inv public.org_invitations;
begin
  perform public._mr_require_auth();
  select lower(u.email) into v_email from auth.users u where u.id = auth.uid();
  select * into inv from public.org_invitations where id = p_id for update;
  if not found or lower(inv.email) <> v_email or inv.status <> 'pending' or inv.expires_at <= now() then
    raise exception 'This invitation is no longer valid' using errcode = '42501';
  end if;
  update public.org_invitations set status = case when p_accept then 'accepted' else 'declined' end, decided_at = now() where id = p_id;
  if p_accept then
    insert into public.memberships (org_id, user_id, role) values (inv.org_id, auth.uid(), inv.role)
    on conflict (org_id, user_id) do update set role = excluded.role;
    perform public._mr_audit(inv.org_id, 'system', inv.org_id::text, 'member.added', 'Invitation accepted (' || inv.role || ')');
  else
    perform public._mr_audit(inv.org_id, 'system', inv.org_id::text, 'member.invitation_declined', 'Invitation declined');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Website shape (in addition to 0003's https:// check)
-- ---------------------------------------------------------------------------
create or replace function public._mr_valid_url(p text) returns boolean
language sql immutable as $$
  select p is null or p = '' or (char_length(p) <= 300 and p ~* '^https://[a-z0-9-]+(\.[a-z0-9-]+)+(:[0-9]+)?(/[^\s<>"''`]*)?$');
$$;

create or replace function public._mr_tg_org_website() returns trigger
language plpgsql set search_path = public as $$
begin
  if (tg_op = 'INSERT' or new.website is distinct from old.website) and not public._mr_valid_url(new.website) then
    raise exception 'Website must be a full address starting with https://';
  end if;
  return new;
end $$;
drop trigger if exists mr_org_website on public.organizations;
create trigger mr_org_website before insert or update of website on public.organizations
  for each row execute function public._mr_tg_org_website();

-- ---------------------------------------------------------------------------
-- 4. Pilot metrics: say what was excluded
-- ---------------------------------------------------------------------------
create or replace function public.mr_pilot_metrics(p_org uuid, p_since timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_since timestamptz := coalesce(p_since, '-infinity'::timestamptz); v jsonb;
begin
  perform public._mr_require_member(p_org);
  with eq as (select * from public.equipment where org_id = p_org and created_at >= v_since),
  rq as (select * from public.requests where org_id = p_org and created_at >= v_since),
  ho as (select * from public.handoffs where org_id = p_org and created_at >= v_since),
  done as (
    select h.id, r.submitted_at,
      (select min((x->>'at')::timestamptz) from jsonb_array_elements(h.history) x where x->>'status' in ('handed_off', 'completed')) as handed_at
    from ho h join public.requests r on r.org_id = h.org_id and r.id = h.request_id
    where h.status in ('handed_off', 'completed')
  ),
  days as (select extract(epoch from (handed_at - submitted_at)) / 86400.0 as d from done where handed_at is not null and submitted_at is not null)
  select jsonb_build_object(
    'since', case when p_since is null then null else p_since end,
    'donations_received', (select count(*) from eq),
    'equipment_approved', (select count(*) from eq where inspection = 'approved'),
    'equipment_rejected', (select count(*) from eq where inspection = 'rejected'),
    'equipment_awaiting_inspection', (select count(*) from eq where inspection = 'pending' and availability <> 'withdrawn'),
    'equipment_withdrawn', (select count(*) from eq where availability = 'withdrawn'),
    'requests_received', (select count(*) from rq),
    'requests_verified', (select count(*) from rq where verification = 'verified'),
    'requests_open_unmatched', (select count(*) from rq where status = 'active'),
    'requests_cancelled', (select count(*) from rq where status = 'cancelled'),
    'matches_approved', (select count(*) from ho),
    'manual_overrides', (select count(*) from ho where manual_override),
    'handoffs_completed', (select count(*) from ho where status in ('handed_off', 'completed')),
    'handoffs_cancelled', (select count(*) from ho where status = 'cancelled'),
    'handoffs_expired', (select count(*) from ho where status = 'expired'),
    'median_days_request_to_handoff', (select percentile_cont(0.5) within group (order by d) from days),
    'median_days_sample', (select count(*) from days),
    'handoffs_missing_dates', (select count(*) from done) - (select count(*) from days),
    'equipment_utilization', case when (select count(*) from eq where inspection = 'approved') = 0 then null
      else round((select count(*) from ho where status in ('handed_off', 'completed'))::numeric / (select count(*) from eq where inspection = 'approved'), 3) end,
    'cancellation_reasons', coalesce((
      select jsonb_agg(jsonb_build_object('reason', reason, 'count', n) order by n desc)
      from (
        select coalesce(nullif(left(x->>'note', 80), ''), 'No reason recorded') as reason, count(*) as n
        from ho h, jsonb_array_elements(h.history) x
        where h.status = 'cancelled' and x->>'status' = 'cancelled'
        group by 1
      ) c), '[]'::jsonb)
  ) into v;
  return v;
end $$;

-- ---------------------------------------------------------------------------
-- Privileges: internal helpers are not callable by clients.
-- ---------------------------------------------------------------------------
revoke all on function public._mr_aal(), public._mr_require_mfa(text), public._mr_valid_url(text), public._mr_tg_org_website() from public, anon, authenticated;
revoke all on function public.mr_add_member(uuid, text, text), public.mr_add_member_by_email(uuid, text, text), public.mr_remove_member(uuid, uuid),
  public.mr_org_invitations(uuid), public.mr_revoke_invitation(uuid, bigint), public.mr_my_invitations(), public.mr_respond_invitation(bigint, boolean),
  public.mr_pending_verifications(), public.mr_review_verification(bigint, text, text), public.mr_pilot_metrics(uuid, timestamptz) from public, anon;
grant execute on function public.mr_add_member(uuid, text, text), public.mr_add_member_by_email(uuid, text, text), public.mr_remove_member(uuid, uuid),
  public.mr_org_invitations(uuid), public.mr_revoke_invitation(uuid, bigint), public.mr_my_invitations(), public.mr_respond_invitation(bigint, boolean),
  public.mr_pending_verifications(), public.mr_review_verification(bigint, text, text), public.mr_pilot_metrics(uuid, timestamptz) to authenticated;
