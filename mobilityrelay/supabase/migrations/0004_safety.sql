-- MobilityRelay 0004: authoritative server-side safety rules.
--
-- ADDITIVE / REPLACING FUNCTIONS ONLY. No table or row is dropped.
--
-- 1. _mr_incompatibility now enforces EVERY hard constraint the TypeScript
--    engine enforces (src/lib/engine/compatibility.ts), so a client cannot
--    approve an unsafe pairing by calling the RPC directly. It is used by
--    _mr_create_handoff, i.e. by optimizer approvals AND manual overrides.
--      * rollator brakes must be recorded as PASSING (unknown = not passed)
--      * seat depth within 2 in (when the request states one)
--      * overall width <= narrowest doorway (unknown width fails)
--      * must fold (unknown fails)
--      * handle height within the item's range (unknown range fails)
--      * delivery required -> item must be deliverable
--      * travel limit (straight-line miles between pickup and request town),
--        waived when the item can be delivered
-- 2. Inspection checklist: mr_record_inspection stores a type-specific
--    checklist, supports "needs more information", and refuses to approve an
--    item with a failing or missing check. The older mr_inspect_equipment can
--    no longer approve rollators (no recorded brake check).
-- 3. Coordinators are notified when a proposal goes stale because data changed.

-- ---------------------------------------------------------------------------
-- 1. Full compatibility
-- ---------------------------------------------------------------------------
create or replace function public._mr_incompatibility(p_org uuid, e public.equipment, r public.requests) returns text
language plpgsql stable security definer set search_path = public as $$
declare v_miles double precision; elat double precision; elng double precision; rlat double precision; rlng double precision;
begin
  if e.inspection <> 'approved' or e.availability <> 'available' then return e.id || ' is not approved and available'; end if;
  if r.status <> 'active' or r.verification <> 'verified' then return r.id || ' is not active and verified'; end if;
  if not (e.type = any (r.accepted_types)) then return e.type || ' is not an accepted type'; end if;
  if e.weight_capacity < r.weight_requirement then return 'supports ' || e.weight_capacity || ' lb; needs ' || r.weight_requirement || ' lb'; end if;
  if public._mr_is_seated(e.type) then
    if e.seat_width is null or r.seat_width is null then return 'seat width missing'; end if;
    if abs(e.seat_width - r.seat_width) > 1 then return 'seat width differs by more than 1 inch'; end if;
  end if;
  if e.type = 'Rollator' and e.brakes_checked is not true then
    return 'rollator brakes were not recorded as passing inspection';
  end if;
  if r.seat_depth is not null and public._mr_is_seated(e.type) then
    if e.seat_depth is null then return 'seat depth not recorded'; end if;
    if abs(e.seat_depth - r.seat_depth) > 2 then return 'seat depth differs by more than 2 inches'; end if;
  end if;
  if r.max_overall_width is not null then
    if e.overall_width is null then return 'overall width not recorded'; end if;
    if e.overall_width > r.max_overall_width then return 'too wide for the doorway (' || e.overall_width || ' in > ' || r.max_overall_width || ' in)'; end if;
  end if;
  if r.needs_foldable and e.foldable is not true then return 'item is not recorded as folding'; end if;
  if r.handle_height is not null and (e.type in ('Walker', 'Rollator') or e.handle_height_min is not null) then
    if e.handle_height_min is null or e.handle_height_max is null then return 'handle-height range not recorded'; end if;
    if r.handle_height < e.handle_height_min or r.handle_height > e.handle_height_max then return 'handle height out of range'; end if;
  end if;
  if r.needs_delivery and not e.can_deliver then return 'recipient needs delivery; item is pickup only'; end if;
  if r.max_travel_miles is not null and not e.can_deliver then
    select coalesce(e.lat, g.lat), coalesce(e.lng, g.lng) into elat, elng from public.regions g where g.name = e.region;
    select g.lat, g.lng into rlat, rlng from public.regions g where g.name = r.region;
    v_miles := public._mr_miles(elat, elng, rlat, rlng);
    if v_miles is null or v_miles > r.max_travel_miles then
      return 'pickup is ' || coalesce(round(v_miles::numeric, 1)::text, 'an unknown distance') || ' mi away; recipient can travel ' || r.max_travel_miles || ' mi';
    end if;
  end if;
  if exists (select 1 from public.vetoes v where v.org_id = p_org and v.equipment_id = e.id and v.request_id = r.id) then
    return 'a coordinator rejected this pairing';
  end if;
  return null;
end $$;

-- Read-only check a coordinator UI can call before approving (same rules).
create or replace function public.mr_check_pair(p_org uuid, p_equipment text, p_request text) returns text
language plpgsql stable security definer set search_path = public as $$
declare e public.equipment; r public.requests;
begin
  perform public._mr_require_member(p_org);
  select * into e from public.equipment where org_id = p_org and id = p_equipment;
  if not found then return 'equipment not found'; end if;
  select * into r from public.requests where org_id = p_org and id = p_request;
  if not found then return 'request not found'; end if;
  return public._mr_incompatibility(p_org, e, r);
end $$;

-- ---------------------------------------------------------------------------
-- 2. Inspection checklist
-- ---------------------------------------------------------------------------
alter table public.inspections add column if not exists checklist jsonb;
alter table public.inspections drop constraint if exists inspections_outcome_check;
alter table public.inspections add constraint inspections_outcome_check check (outcome in ('approved', 'rejected', 'reopened', 'needs_info'));

create or replace function public._mr_checklist_keys(t public.equipment_type) returns text[]
language sql immutable as $$
  select array['frame', 'folding', 'parts', 'cleaned', 'capacityLabel']
    || case when t in ('Manual wheelchair', 'Transport chair', 'Rollator', 'Knee scooter', 'Walker') then array['wheels'] else '{}'::text[] end
    || case when t in ('Manual wheelchair', 'Transport chair', 'Rollator', 'Knee scooter') then array['brakes'] else '{}'::text[] end;
$$;

-- Returns NULL when the checklist allows approval, else the reason it does not.
create or replace function public._mr_checklist_problem(t public.equipment_type, c jsonb) returns text
language plpgsql immutable as $$
declare k text; v text;
begin
  if c is null or jsonb_typeof(c) <> 'object' then return 'checklist missing'; end if;
  foreach k in array public._mr_checklist_keys(t) loop
    v := c->>k;
    if v is null then return 'checklist item "' || k || '" not answered'; end if;
    if v not in ('pass', 'fail', 'na') then return 'invalid checklist value'; end if;
    if v = 'fail' then return 'checklist item "' || k || '" failed'; end if;
    if v = 'na' and not (k = 'folding' or (k = 'wheels' and t = 'Walker')) then return 'checklist item "' || k || '" cannot be marked does-not-apply'; end if;
  end loop;
  return null;
end $$;

create or replace function public.mr_record_inspection(p_org uuid, p_id text, p_outcome text, p_notes text, p_checklist jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare e public.equipment; v_problem text;
begin
  perform public._mr_require_member(p_org);
  if p_outcome not in ('approved', 'rejected', 'needs_info') then raise exception 'Outcome must be approved, rejected or needs_info'; end if;
  select * into e from public.equipment where org_id = p_org and id = p_id for update;
  if not found then raise exception 'Equipment % not found', p_id; end if;
  if e.inspection <> 'pending' then raise exception '% is already %. Reopen the inspection to change it.', p_id, e.inspection; end if;
  if e.availability = 'withdrawn' then raise exception '% was withdrawn.', p_id; end if;
  if p_outcome in ('rejected', 'needs_info') and char_length(trim(coalesce(p_notes, ''))) < 3 then raise exception 'Give a short reason'; end if;
  if p_outcome = 'approved' then
    v_problem := public._mr_checklist_problem(e.type, p_checklist);
    if v_problem is not null then raise exception 'Cannot approve: %', v_problem; end if;
  end if;
  insert into public.inspections (org_id, id, equipment_id, actor_id, actor, outcome, notes, checklist)
  values (p_org, public._mr_next_id(p_org, 'IN', 0), p_id, auth.uid(), public._mr_actor(), p_outcome, left(trim(coalesce(p_notes, '')), 300),
    case when jsonb_typeof(p_checklist) = 'object' then p_checklist else null end);
  if p_outcome = 'needs_info' then
    perform public._mr_audit(p_org, 'equipment', p_id, 'equipment.needs_info', p_id || ' needs more information: ' || trim(p_notes));
    perform public._mr_notify(e.donor_user_id, 'donation.needs_info', 'The organization needs more information', 'About ' || p_id || ': ' || left(trim(p_notes), 200), '/account/donations');
    return p_id;
  end if;
  update public.equipment set inspection = p_outcome::public.inspection_status, updated_at = now(),
    brakes_checked = case when p_outcome = 'approved' and (p_checklist ? 'brakes') then (p_checklist->>'brakes') = 'pass' else brakes_checked end
  where org_id = p_org and id = p_id;
  perform public._mr_audit(p_org, 'equipment', p_id, 'equipment.' || p_outcome,
    case when p_outcome = 'approved' then 'Approved ' || p_id || ' after checklist inspection' else 'Rejected ' || p_id || ': ' || trim(p_notes) end);
  return p_id;
end $$;

-- The original command stays for compatibility, but can no longer approve a
-- rollator without a recorded passing brake check.
create or replace function public.mr_inspect_equipment(p_org uuid, p_id text, p_outcome text, p_notes text) returns text
language plpgsql security definer set search_path = public as $$
declare e public.equipment;
begin
  perform public._mr_require_member(p_org);
  if p_outcome not in ('approved', 'rejected') then raise exception 'Outcome must be approved or rejected'; end if;
  select * into e from public.equipment where org_id = p_org and id = p_id for update;
  if not found then raise exception 'Equipment % not found', p_id; end if;
  if e.inspection <> 'pending' then raise exception '% is already %. Reopen the inspection to change it.', p_id, e.inspection; end if;
  if e.availability = 'withdrawn' then raise exception '% was withdrawn.', p_id; end if;
  if p_outcome = 'rejected' and char_length(trim(coalesce(p_notes, ''))) < 3 then raise exception 'Give a short reason'; end if;
  if p_outcome = 'approved' and e.type = 'Rollator' and e.brakes_checked is not true then
    raise exception 'Record a passing brake check (inspection checklist) before approving a rollator.';
  end if;
  update public.equipment set inspection = p_outcome::public.inspection_status, updated_at = now() where org_id = p_org and id = p_id;
  insert into public.inspections (org_id, id, equipment_id, actor_id, actor, outcome, notes)
  values (p_org, public._mr_next_id(p_org, 'IN', 0), p_id, auth.uid(), public._mr_actor(), p_outcome, left(trim(coalesce(p_notes, '')), 300));
  perform public._mr_audit(p_org, 'equipment', p_id, 'equipment.' || p_outcome,
    case when p_outcome = 'approved' then 'Approved ' || p_id || ' after inspection' else 'Rejected ' || p_id || ': ' || trim(p_notes) end);
  return p_id;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Tell coordinators when proposals go stale
-- ---------------------------------------------------------------------------
create or replace function public._mr_stale(p_org uuid, p_equipment text, p_request text) returns void
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update public.proposed_matches set status = 'stale'
  where org_id = p_org and status = 'proposed'
    and ((p_equipment is not null and equipment_id = p_equipment) or (p_request is not null and request_id = p_request));
  get diagnostics n = row_count;
  if n > 0 then
    perform public._mr_notify_org(p_org, 'match.stale', 'Matching needs to be re-run',
      n || ' proposed match(es) changed because ' || coalesce(p_equipment, p_request) || ' was edited. Re-run matching before approving.', '/org/matching');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
revoke all on function public._mr_incompatibility(uuid, public.equipment, public.requests), public._mr_checklist_keys(public.equipment_type),
  public._mr_checklist_problem(public.equipment_type, jsonb), public._mr_stale(uuid, text, text) from public, anon, authenticated;
revoke all on function public.mr_record_inspection(uuid, text, text, text, jsonb), public.mr_check_pair(uuid, text, text) from public, anon;
grant execute on function public.mr_record_inspection(uuid, text, text, text, jsonb), public.mr_check_pair(uuid, text, text),
  public.mr_inspect_equipment(uuid, text, text, text) to authenticated;
