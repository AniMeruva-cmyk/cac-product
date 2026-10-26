-- MobilityRelay: server-side commands.
--
-- Each public mr_* function mirrors one command in src/lib/domain/commands.ts
-- and enforces the same rules on the server. All are SECURITY DEFINER (they
-- run with table-owner rights) and therefore begin by checking that the
-- caller is a member of the organization. Clients cannot write tables
-- directly (see RLS in 0001_schema.sql).

-- ---------------------------------------------------------------------------
-- Helpers (not executable by clients)
-- ---------------------------------------------------------------------------
create or replace function public._mr_require_member(p_org uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.mr_is_member(p_org) then
    raise exception 'Not authorized for this organization' using errcode = '42501';
  end if;
end $$;

create or replace function public._mr_actor() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select u.email from auth.users u where u.id = auth.uid()), 'Coordinator');
$$;

create or replace function public._mr_next_id(p_org uuid, p_prefix text, p_start integer) returns text
language plpgsql security definer set search_path = public as $$
declare v integer;
begin
  insert into public.id_counters as c (org_id, prefix, value) values (p_org, p_prefix, p_start + 1)
  on conflict (org_id, prefix) do update set value = c.value + 1
  returning value into v;
  return p_prefix || '-' || v;
end $$;

create or replace function public._mr_audit(p_org uuid, p_entity text, p_entity_id text, p_action text, p_summary text) returns void
language sql security definer set search_path = public as $$
  insert into public.audit_events (org_id, actor_id, actor, entity, entity_id, action, summary)
  values (p_org, auth.uid(), public._mr_actor(), p_entity, p_entity_id, p_action, p_summary);
$$;

create or replace function public._mr_miles(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision) returns double precision
language sql immutable as $$
  select 2 * 3958.8 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  ));
$$;

create or replace function public._mr_is_seated(t public.equipment_type) returns boolean
language sql immutable as $$ select t in ('Manual wheelchair', 'Transport chair'); $$;

-- Returns NULL when the pair satisfies every hard constraint, else a reason.
-- Same rules as src/lib/engine/compatibility.ts.
create or replace function public._mr_incompatibility(p_org uuid, e public.equipment, r public.requests) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if e.inspection <> 'approved' or e.availability <> 'available' then return e.id || ' is not approved and available'; end if;
  if r.status <> 'active' or r.verification <> 'verified' then return r.id || ' is not active and verified'; end if;
  if not (e.type = any (r.accepted_types)) then return e.type || ' is not an accepted type'; end if;
  if e.weight_capacity < r.weight_requirement then return 'supports ' || e.weight_capacity || ' lb; needs ' || r.weight_requirement || ' lb'; end if;
  if public._mr_is_seated(e.type) then
    if e.seat_width is null or r.seat_width is null then return 'seat width missing'; end if;
    if abs(e.seat_width - r.seat_width) > 1 then return 'seat width differs by more than 1 inch'; end if;
  end if;
  if exists (select 1 from public.vetoes v where v.org_id = p_org and v.equipment_id = e.id and v.request_id = r.id) then
    return 'a coordinator rejected this pairing';
  end if;
  return null;
end $$;

create or replace function public._mr_stale(p_org uuid, p_equipment text, p_request text) returns void
language sql security definer set search_path = public as $$
  update public.proposed_matches set status = 'stale'
  where org_id = p_org and status = 'proposed'
    and ((p_equipment is not null and equipment_id = p_equipment) or (p_request is not null and request_id = p_request));
$$;

create or replace function public._mr_history(h jsonb, p_status text, p_note text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(h, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('status', p_status, 'at', now(), 'actor', public._mr_actor(), 'note', p_note));
$$;

create or replace function public._mr_release(p_org uuid, h public.handoffs, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.equipment set availability = 'available', updated_at = now() where org_id = p_org and id = h.equipment_id and availability = 'reserved';
  update public.requests set status = 'active', updated_at = now() where org_id = p_org and id = h.request_id and status = 'reserved';
  update public.reservations set released_at = now(), release_reason = p_reason where org_id = p_org and handoff_id = h.id and released_at is null;
end $$;

create or replace function public._mr_expire_due(p_org uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare h public.handoffs; n integer := 0;
begin
  for h in select * from public.handoffs where org_id = p_org and status = 'reserved' and reserved_until < now() for update loop
    update public.handoffs set status = 'expired', history = public._mr_history(history, 'expired', 'Reservation window ended without a handoff')
      where org_id = p_org and id = h.id;
    perform public._mr_release(p_org, h, 'expired');
    perform public._mr_audit(p_org, 'handoff', h.id, 'handoff.expired', h.id || ' expired; ' || h.equipment_id || ' and ' || h.request_id || ' released for matching');
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public._mr_create_handoff(p_org uuid, p_equipment text, p_request text, p_proposal text, p_run text, p_manual boolean, p_note text)
returns text language plpgsql security definer set search_path = public as $$
declare e public.equipment; r public.requests; v_reason text; v_id text; v_hist jsonb := '[]'; v_run_at timestamptz; v_miles double precision; rp public.regions; ep_lat double precision; ep_lng double precision;
begin
  select * into e from public.equipment where org_id = p_org and id = p_equipment for update;
  if not found then raise exception 'Equipment % not found', p_equipment; end if;
  select * into r from public.requests where org_id = p_org and id = p_request for update;
  if not found then raise exception 'Request % not found', p_request; end if;
  if exists (select 1 from public.handoffs where org_id = p_org and equipment_id = p_equipment and status in ('approved', 'reserved', 'handed_off')) then
    raise exception '% is already in an active handoff.', p_equipment;
  end if;
  if exists (select 1 from public.handoffs where org_id = p_org and request_id = p_request and status in ('approved', 'reserved', 'handed_off')) then
    raise exception '% already has an active handoff.', p_request;
  end if;
  v_reason := public._mr_incompatibility(p_org, e, r);
  if v_reason is not null then
    raise exception 'Cannot approve: the data changed since matching and this pair no longer qualifies (%).', v_reason;
  end if;
  select * into rp from public.regions where name = r.region;
  select coalesce(e.lat, g.lat), coalesce(e.lng, g.lng) into ep_lat, ep_lng from public.regions g where g.name = e.region;
  v_miles := public._mr_miles(ep_lat, ep_lng, rp.lat, rp.lng);
  v_id := public._mr_next_id(p_org, 'HO', 3000);
  if p_proposal is not null then
    select at into v_run_at from public.match_runs where org_id = p_org and id = p_run;
    v_hist := jsonb_build_array(jsonb_build_object('status', 'proposed', 'at', v_run_at, 'actor', 'Matching engine', 'note', 'Proposed in ' || p_run));
  end if;
  v_hist := public._mr_history(v_hist, 'approved', p_note);
  begin
    insert into public.handoffs (org_id, id, proposal_id, run_id, equipment_id, request_id, status, miles, manual_override, history)
    values (p_org, v_id, p_proposal, p_run, p_equipment, p_request, 'approved', v_miles, p_manual, v_hist);
  exception when unique_violation then
    raise exception 'Another coordinator just assigned % or %. Refresh and rerun matching.', p_equipment, p_request;
  end;
  update public.equipment set availability = 'reserved', updated_at = now() where org_id = p_org and id = p_equipment;
  update public.requests set status = 'reserved', updated_at = now() where org_id = p_org and id = p_request;
  perform public._mr_stale(p_org, p_equipment, p_request);
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Equipment
-- ---------------------------------------------------------------------------
create or replace function public.mr_create_equipment(p_org uuid, p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare v_id text;
begin
  perform public._mr_require_member(p_org);
  v_id := public._mr_next_id(p_org, 'EQ', 1000);
  insert into public.equipment (org_id, id, type, description, condition, weight_capacity, seat_width, region, lat, lng, received_at, notes, inspection, availability)
  values (
    p_org, v_id, (p->>'type')::public.equipment_type, trim(p->>'description'), (p->>'condition')::public.condition_grade,
    (p->>'weightCapacity')::integer, (p->>'seatWidth')::integer, p->>'region',
    (p->'location'->>'lat')::double precision, (p->'location'->>'lng')::double precision,
    coalesce((p->>'receivedAt')::timestamptz, now()), coalesce(trim(p->>'notes'), ''),
    'pending', 'available'  -- never auto-approved
  );
  perform public._mr_audit(p_org, 'equipment', v_id, 'equipment.created', 'Received ' || v_id || ' (' || (p->>'type') || '); pending inspection');
  return v_id;
end $$;

create or replace function public.mr_update_equipment(p_org uuid, p_id text, p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare e public.equipment; v_spec boolean;
begin
  perform public._mr_require_member(p_org);
  select * into e from public.equipment where org_id = p_org and id = p_id for update;
  if not found then raise exception 'Equipment % not found', p_id; end if;
  if e.availability in ('reserved', 'handed_off') then raise exception '% is in a handoff; cancel the handoff before editing it.', p_id; end if;
  if e.availability = 'withdrawn' then raise exception '% was withdrawn and can no longer be edited.', p_id; end if;
  v_spec := e.type <> (p->>'type')::public.equipment_type
    or e.seat_width is distinct from (p->>'seatWidth')::integer
    or e.weight_capacity <> (p->>'weightCapacity')::integer
    or e.condition <> (p->>'condition')::public.condition_grade;
  update public.equipment set
    type = (p->>'type')::public.equipment_type, description = trim(p->>'description'), condition = (p->>'condition')::public.condition_grade,
    weight_capacity = (p->>'weightCapacity')::integer, seat_width = (p->>'seatWidth')::integer, region = p->>'region',
    lat = (p->'location'->>'lat')::double precision, lng = (p->'location'->>'lng')::double precision,
    notes = coalesce(trim(p->>'notes'), ''), updated_at = now(),
    inspection = case when v_spec and e.inspection = 'approved' then 'pending'::public.inspection_status else e.inspection end
  where org_id = p_org and id = p_id;
  if v_spec and e.inspection = 'approved' then
    insert into public.inspections (org_id, id, equipment_id, actor_id, actor, outcome, notes)
    values (p_org, public._mr_next_id(p_org, 'IN', 0), p_id, auth.uid(), public._mr_actor(), 'reopened', 'Specifications changed; re-inspection required');
  end if;
  perform public._mr_stale(p_org, p_id, null);
  perform public._mr_audit(p_org, 'equipment', p_id, 'equipment.updated', 'Edited ' || p_id);
  return p_id;
end $$;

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
  update public.equipment set inspection = p_outcome::public.inspection_status, updated_at = now() where org_id = p_org and id = p_id;
  insert into public.inspections (org_id, id, equipment_id, actor_id, actor, outcome, notes)
  values (p_org, public._mr_next_id(p_org, 'IN', 0), p_id, auth.uid(), public._mr_actor(), p_outcome, left(trim(coalesce(p_notes, '')), 300));
  perform public._mr_audit(p_org, 'equipment', p_id, 'equipment.' || p_outcome,
    case when p_outcome = 'approved' then 'Approved ' || p_id || ' after inspection' else 'Rejected ' || p_id || ': ' || trim(p_notes) end);
  return p_id;
end $$;

create or replace function public.mr_reopen_inspection(p_org uuid, p_id text, p_notes text) returns text
language plpgsql security definer set search_path = public as $$
declare e public.equipment;
begin
  perform public._mr_require_member(p_org);
  select * into e from public.equipment where org_id = p_org and id = p_id for update;
  if not found then raise exception 'Equipment % not found', p_id; end if;
  if e.inspection = 'pending' then raise exception '% is already pending inspection.', p_id; end if;
  if e.availability not in ('available', 'unavailable') then raise exception '% is %; its inspection cannot be reopened.', p_id, e.availability; end if;
  update public.equipment set inspection = 'pending', updated_at = now() where org_id = p_org and id = p_id;
  insert into public.inspections (org_id, id, equipment_id, actor_id, actor, outcome, notes)
  values (p_org, public._mr_next_id(p_org, 'IN', 0), p_id, auth.uid(), public._mr_actor(), 'reopened', left(trim(coalesce(p_notes, '')), 300));
  perform public._mr_stale(p_org, p_id, null);
  perform public._mr_audit(p_org, 'equipment', p_id, 'equipment.reopened', 'Reopened inspection for ' || p_id);
  return p_id;
end $$;

create or replace function public.mr_set_availability(p_org uuid, p_id text, p_to text, p_reason text) returns text
language plpgsql security definer set search_path = public as $$
declare e public.equipment;
begin
  perform public._mr_require_member(p_org);
  if p_to not in ('available', 'unavailable', 'withdrawn') then raise exception 'Invalid availability'; end if;
  select * into e from public.equipment where org_id = p_org and id = p_id for update;
  if not found then raise exception 'Equipment % not found', p_id; end if;
  if e.availability in ('reserved', 'handed_off') then raise exception '% is in a handoff; cancel the handoff first.', p_id; end if;
  if e.availability = 'withdrawn' then raise exception '% was already withdrawn.', p_id; end if;
  if e.availability::text = p_to then raise exception '% is already %.', p_id, p_to; end if;
  update public.equipment set availability = p_to::public.availability_status, updated_at = now() where org_id = p_org and id = p_id;
  perform public._mr_stale(p_org, p_id, null);
  perform public._mr_audit(p_org, 'equipment', p_id, 'equipment.' || p_to, p_id || ': ' || e.availability || ' → ' || p_to || coalesce(' (' || nullif(trim(p_reason), '') || ')', ''));
  return p_id;
end $$;

-- ---------------------------------------------------------------------------
-- Requests
-- ---------------------------------------------------------------------------
create or replace function public._mr_check_request_payload(p jsonb) returns void
language plpgsql immutable as $$
begin
  if (p->>'pseudonym') ~ '^[A-Za-z]{2,}\s+[A-Za-z]{2,}$' then raise exception 'Looks like a full name. Use initials such as "J.M." instead'; end if;
  if coalesce(p->>'notes', '') ~* '(diagnos|surgery|cancer|stroke|dementia|diabetes|hiv|ssn|social security)' then
    raise exception 'Do not record diagnoses or medical details. Keep notes logistical.';
  end if;
end $$;

create or replace function public.mr_create_request(p_org uuid, p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare v_id text; v_types public.equipment_type[];
begin
  perform public._mr_require_member(p_org);
  perform public._mr_check_request_payload(p);
  v_types := array(select jsonb_array_elements_text(p->'acceptedTypes'))::public.equipment_type[];
  v_id := public._mr_next_id(p_org, 'RQ', 2000);
  insert into public.requests (org_id, id, pseudonym, accepted_types, weight_requirement, seat_width, urgency, submitted_at, region, status, verification, notes)
  values (
    p_org, v_id, trim(p->>'pseudonym'), v_types, (p->>'weightRequirement')::integer,
    case when v_types && array['Manual wheelchair', 'Transport chair']::public.equipment_type[] then (p->>'seatWidth')::integer else null end,
    (p->>'urgency')::smallint, coalesce((p->>'submittedAt')::timestamptz, now()), p->>'region', 'active',
    case when coalesce((p->>'verified')::boolean, false) then 'verified'::public.verification_status else 'unverified'::public.verification_status end,
    coalesce(trim(p->>'notes'), '')
  );
  perform public._mr_audit(p_org, 'request', v_id, 'request.created', 'Created ' || v_id);
  return v_id;
end $$;

create or replace function public.mr_update_request(p_org uuid, p_id text, p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare r public.requests; v_types public.equipment_type[];
begin
  perform public._mr_require_member(p_org);
  perform public._mr_check_request_payload(p);
  select * into r from public.requests where org_id = p_org and id = p_id for update;
  if not found then raise exception 'Request % not found', p_id; end if;
  if r.status <> 'active' then raise exception '% is %; only active requests can be edited.', p_id, r.status; end if;
  v_types := array(select jsonb_array_elements_text(p->'acceptedTypes'))::public.equipment_type[];
  update public.requests set
    pseudonym = trim(p->>'pseudonym'), accepted_types = v_types, weight_requirement = (p->>'weightRequirement')::integer,
    seat_width = case when v_types && array['Manual wheelchair', 'Transport chair']::public.equipment_type[] then (p->>'seatWidth')::integer else null end,
    urgency = (p->>'urgency')::smallint, region = p->>'region', notes = coalesce(trim(p->>'notes'), ''), updated_at = now()
  where org_id = p_org and id = p_id;
  perform public._mr_stale(p_org, null, p_id);
  perform public._mr_audit(p_org, 'request', p_id, 'request.updated', 'Edited ' || p_id);
  return p_id;
end $$;

create or replace function public.mr_verify_request(p_org uuid, p_id text) returns text
language plpgsql security definer set search_path = public as $$
declare r public.requests;
begin
  perform public._mr_require_member(p_org);
  select * into r from public.requests where org_id = p_org and id = p_id for update;
  if not found then raise exception 'Request % not found', p_id; end if;
  if r.verification = 'verified' then raise exception '% is already verified.', p_id; end if;
  update public.requests set verification = 'verified', updated_at = now() where org_id = p_org and id = p_id;
  perform public._mr_audit(p_org, 'request', p_id, 'request.verified', 'Verified ' || p_id);
  return p_id;
end $$;

create or replace function public.mr_set_urgency(p_org uuid, p_id text, p_urgency integer) returns text
language plpgsql security definer set search_path = public as $$
declare r public.requests;
begin
  perform public._mr_require_member(p_org);
  if p_urgency not between 1 and 3 then raise exception 'Urgency must be 1, 2 or 3.'; end if;
  select * into r from public.requests where org_id = p_org and id = p_id for update;
  if not found then raise exception 'Request % not found', p_id; end if;
  if r.status <> 'active' then raise exception '% is %; urgency can only change on active requests.', p_id, r.status; end if;
  update public.requests set urgency = p_urgency, updated_at = now() where org_id = p_org and id = p_id;
  perform public._mr_stale(p_org, null, p_id);
  perform public._mr_audit(p_org, 'request', p_id, 'request.prioritized', p_id || ' urgency ' || r.urgency || ' → ' || p_urgency);
  return p_id;
end $$;

create or replace function public.mr_set_request_status(p_org uuid, p_id text, p_to text, p_reason text) returns text
language plpgsql security definer set search_path = public as $$
declare r public.requests;
begin
  perform public._mr_require_member(p_org);
  select * into r from public.requests where org_id = p_org and id = p_id for update;
  if not found then raise exception 'Request % not found', p_id; end if;
  if p_to in ('cancelled', 'closed') then
    if r.status <> 'active' then raise exception '% is %; cancel its handoff first if one is active.', p_id, r.status; end if;
    if char_length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Give a short reason'; end if;
  elsif p_to = 'active' then
    if r.status not in ('cancelled', 'closed') then raise exception '% is %; only cancelled or closed requests can be reopened.', p_id, r.status; end if;
  else
    raise exception 'Invalid status';
  end if;
  update public.requests set status = p_to::public.request_status, updated_at = now() where org_id = p_org and id = p_id;
  perform public._mr_stale(p_org, null, p_id);
  perform public._mr_audit(p_org, 'request', p_id, case when p_to = 'active' then 'request.reopened' else 'request.' || p_to end,
    case when p_to = 'active' then 'Reopened ' || p_id else p_id || ' ' || p_to || ': ' || trim(p_reason) end);
  return p_id;
end $$;

-- ---------------------------------------------------------------------------
-- Matching runs and proposals
-- ---------------------------------------------------------------------------
-- The optimizer runs in the coordinator's browser (same code as the demo);
-- this stores its output. Proposals are only suggestions: approving one
-- re-validates every constraint server-side in _mr_create_handoff.
create or replace function public.mr_record_match_run(p_org uuid, p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare v_id text; v_seq integer; v_prop jsonb; v_k integer := 0;
begin
  perform public._mr_require_member(p_org);
  perform public._mr_expire_due(p_org);
  v_id := public._mr_next_id(p_org, 'RUN', 0);
  v_seq := split_part(v_id, '-', 2)::integer;
  update public.proposed_matches set status = 'stale' where org_id = p_org and status = 'proposed';
  insert into public.match_runs (org_id, id, seq, actor_id, actor, mode, fill_reward, ms, unmatched_request_ids, unused_equipment_ids, metrics, fcfs_metrics)
  values (p_org, v_id, v_seq, auth.uid(), public._mr_actor(), coalesce(p->>'mode', 'v2'), (p->>'fillReward')::double precision, (p->>'ms')::double precision,
    array(select jsonb_array_elements_text(coalesce(p->'unmatchedRequestIds', '[]'))), array(select jsonb_array_elements_text(coalesce(p->'unusedEquipmentIds', '[]'))),
    p->'metrics', p->'fcfsMetrics');
  for v_prop in select * from jsonb_array_elements(coalesce(p->'proposals', '[]')) loop
    v_k := v_k + 1;
    insert into public.proposed_matches (org_id, id, run_id, equipment_id, request_id, miles, cost, status)
    values (p_org, v_id || '-P' || v_k, v_id, v_prop->>'equipmentId', v_prop->>'requestId', (v_prop->>'miles')::double precision, v_prop->'cost', 'proposed');
  end loop;
  -- Keep the 15 most recent runs.
  delete from public.match_runs where org_id = p_org and seq <= v_seq - 15;
  perform public._mr_audit(p_org, 'match_run', v_id, 'match.run',
    v_id || ': ' || v_k || ' of ' || coalesce(p->'metrics'->>'open', '?') || ' requests proposed (first-come baseline: ' || coalesce(p->'fcfsMetrics'->>'filled', '?') || ')');
  return v_id;
end $$;

create or replace function public.mr_approve_proposal(p_org uuid, p_proposal text) returns text
language plpgsql security definer set search_path = public as $$
declare pr public.proposed_matches; v_latest text; v_h text;
begin
  perform public._mr_require_member(p_org);
  select * into pr from public.proposed_matches where org_id = p_org and id = p_proposal for update;
  if not found then raise exception 'Proposal % not found', p_proposal; end if;
  if pr.status <> 'proposed' then raise exception 'This proposal is %. Rerun matching to get current proposals.', pr.status; end if;
  select id into v_latest from public.match_runs where org_id = p_org order by seq desc limit 1;
  if v_latest is distinct from pr.run_id then raise exception 'This proposal is from an older run. Rerun matching first.'; end if;
  v_h := public._mr_create_handoff(p_org, pr.equipment_id, pr.request_id, pr.id, pr.run_id, false, 'Approved from optimizer proposal');
  update public.proposed_matches set status = 'approved', decided_at = now(), decided_by = public._mr_actor() where org_id = p_org and id = p_proposal;
  perform public._mr_audit(p_org, 'handoff', v_h, 'handoff.approved', 'Approved ' || pr.equipment_id || ' → ' || pr.request_id || ' (' || v_h || '); item held');
  return v_h;
end $$;

create or replace function public.mr_reject_proposal(p_org uuid, p_proposal text, p_reason text) returns text
language plpgsql security definer set search_path = public as $$
declare pr public.proposed_matches;
begin
  perform public._mr_require_member(p_org);
  if char_length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Give a short reason'; end if;
  select * into pr from public.proposed_matches where org_id = p_org and id = p_proposal for update;
  if not found then raise exception 'Proposal % not found', p_proposal; end if;
  if pr.status <> 'proposed' then raise exception 'This proposal is %.', pr.status; end if;
  update public.proposed_matches set status = 'rejected', decided_at = now(), decided_by = public._mr_actor() where org_id = p_org and id = p_proposal;
  insert into public.vetoes (org_id, equipment_id, request_id, actor, reason) values (p_org, pr.equipment_id, pr.request_id, public._mr_actor(), left(trim(p_reason), 300))
  on conflict do nothing;
  perform public._mr_audit(p_org, 'proposal', p_proposal, 'proposal.rejected', 'Rejected pairing ' || pr.equipment_id || ' → ' || pr.request_id || ': ' || trim(p_reason) || '. Excluded from future runs.');
  return p_proposal;
end $$;

create or replace function public.mr_unreject_proposal(p_org uuid, p_proposal text) returns text
language plpgsql security definer set search_path = public as $$
declare pr public.proposed_matches;
begin
  perform public._mr_require_member(p_org);
  select * into pr from public.proposed_matches where org_id = p_org and id = p_proposal for update;
  if not found then raise exception 'Proposal % not found', p_proposal; end if;
  if pr.status <> 'rejected' then raise exception 'Only rejected proposals can be restored.'; end if;
  delete from public.vetoes where org_id = p_org and equipment_id = pr.equipment_id and request_id = pr.request_id;
  update public.proposed_matches set status = 'proposed', decided_at = null, decided_by = null where org_id = p_org and id = p_proposal;
  perform public._mr_audit(p_org, 'proposal', p_proposal, 'proposal.restored', 'Undid rejection of ' || pr.equipment_id || ' → ' || pr.request_id);
  return p_proposal;
end $$;

create or replace function public.mr_approve_override(p_org uuid, p_equipment text, p_request text, p_reason text) returns text
language plpgsql security definer set search_path = public as $$
declare v_h text;
begin
  perform public._mr_require_member(p_org);
  if char_length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Give a short reason'; end if;
  v_h := public._mr_create_handoff(p_org, p_equipment, p_request, null, null, true, 'Manual override: ' || left(trim(p_reason), 280));
  perform public._mr_audit(p_org, 'handoff', v_h, 'handoff.override', 'Manual override ' || p_equipment || ' → ' || p_request || ' (' || v_h || '): ' || trim(p_reason));
  return v_h;
end $$;

-- ---------------------------------------------------------------------------
-- Handoffs
-- ---------------------------------------------------------------------------
create or replace function public.mr_reserve_handoff(p_org uuid, p_id text, p_days integer, p_note text) returns text
language plpgsql security definer set search_path = public as $$
declare h public.handoffs; v_until timestamptz;
begin
  perform public._mr_require_member(p_org);
  if p_days not between 1 and 30 then raise exception 'Reservation window must be 1 to 30 days'; end if;
  select * into h from public.handoffs where org_id = p_org and id = p_id for update;
  if not found then raise exception 'Handoff % not found', p_id; end if;
  if h.status <> 'approved' then raise exception 'Handoff % is %; it cannot move to reserved.', p_id, h.status; end if;
  v_until := now() + make_interval(days => p_days);
  update public.handoffs set status = 'reserved', reserved_until = v_until, pickup_note = left(coalesce(trim(p_note), ''), 200),
    history = public._mr_history(history, 'reserved', coalesce(nullif(trim(p_note), ''), 'Held for ' || p_days || ' day(s)'))
  where org_id = p_org and id = p_id;
  insert into public.reservations (org_id, handoff_id, equipment_id, expires_at) values (p_org, p_id, h.equipment_id, v_until);
  perform public._mr_audit(p_org, 'handoff', p_id, 'handoff.reserved', p_id || ' reserved until ' || to_char(v_until, 'YYYY-MM-DD'));
  return p_id;
end $$;

create or replace function public.mr_hand_off(p_org uuid, p_id text) returns text
language plpgsql security definer set search_path = public as $$
declare h public.handoffs;
begin
  perform public._mr_require_member(p_org);
  perform public._mr_expire_due(p_org);
  select * into h from public.handoffs where org_id = p_org and id = p_id for update;
  if not found then raise exception 'Handoff % not found', p_id; end if;
  if h.status <> 'reserved' then raise exception 'Handoff % is %; it cannot move to handed off.', p_id, h.status; end if;
  update public.handoffs set status = 'handed_off', history = public._mr_history(history, 'handed_off', 'Equipment handed to recipient') where org_id = p_org and id = p_id;
  update public.equipment set availability = 'handed_off', updated_at = now() where org_id = p_org and id = h.equipment_id;
  update public.reservations set released_at = now(), release_reason = 'handed off' where org_id = p_org and handoff_id = p_id and released_at is null;
  perform public._mr_audit(p_org, 'handoff', p_id, 'handoff.handed_off', h.equipment_id || ' handed off for ' || h.request_id);
  return p_id;
end $$;

create or replace function public.mr_complete_handoff(p_org uuid, p_id text) returns text
language plpgsql security definer set search_path = public as $$
declare h public.handoffs;
begin
  perform public._mr_require_member(p_org);
  select * into h from public.handoffs where org_id = p_org and id = p_id for update;
  if not found then raise exception 'Handoff % not found', p_id; end if;
  if h.status <> 'handed_off' then raise exception 'Handoff % is %; it cannot move to completed.', p_id, h.status; end if;
  update public.handoffs set status = 'completed', history = public._mr_history(history, 'completed', 'Follow-up confirmed') where org_id = p_org and id = p_id;
  update public.requests set status = 'fulfilled', updated_at = now() where org_id = p_org and id = h.request_id;
  perform public._mr_audit(p_org, 'handoff', p_id, 'handoff.completed', p_id || ' completed; ' || h.request_id || ' fulfilled');
  return p_id;
end $$;

create or replace function public.mr_cancel_handoff(p_org uuid, p_id text, p_reason text) returns text
language plpgsql security definer set search_path = public as $$
declare h public.handoffs;
begin
  perform public._mr_require_member(p_org);
  if char_length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Give a short reason'; end if;
  select * into h from public.handoffs where org_id = p_org and id = p_id for update;
  if not found then raise exception 'Handoff % not found', p_id; end if;
  if h.status not in ('approved', 'reserved') then raise exception 'Handoff % is %; it cannot move to cancelled.', p_id, h.status; end if;
  update public.handoffs set status = 'cancelled', history = public._mr_history(history, 'cancelled', left(trim(p_reason), 300)) where org_id = p_org and id = p_id;
  perform public._mr_release(p_org, h, 'cancelled');
  perform public._mr_audit(p_org, 'handoff', p_id, 'handoff.cancelled', p_id || ' cancelled: ' || trim(p_reason) || '. ' || h.equipment_id || ' and ' || h.request_id || ' released.');
  return p_id;
end $$;

create or replace function public.mr_expire_due(p_org uuid) returns integer
language plpgsql security definer set search_path = public as $$
begin
  perform public._mr_require_member(p_org);
  return public._mr_expire_due(p_org);
end $$;

-- ---------------------------------------------------------------------------
-- Administration
-- ---------------------------------------------------------------------------
-- Run from the Supabase SQL editor (service role) to create an organization
-- and make an existing Auth user its administrator. Not callable by clients.
create or replace function public.mr_bootstrap_organization(p_name text, p_admin_email text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_user uuid;
begin
  select id into v_user from auth.users where lower(email) = lower(p_admin_email);
  if v_user is null then raise exception 'No Auth user with email % (create the user in Authentication > Users first)', p_admin_email; end if;
  insert into public.organizations (name) values (p_name) returning id into v_org;
  insert into public.memberships (org_id, user_id, role) values (v_org, v_user, 'admin');
  insert into public.audit_events (org_id, actor, entity, entity_id, action, summary) values (v_org, 'System', 'system', v_org::text, 'org.created', 'Organization created');
  return v_org;
end $$;

-- Organization admins can add existing Auth users as coordinators or admins.
create or replace function public.mr_add_member(p_org uuid, p_email text, p_role text) returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  if not public.mr_is_admin(p_org) then raise exception 'Only organization administrators can add members' using errcode = '42501'; end if;
  if p_role not in ('coordinator', 'admin') then raise exception 'Invalid role'; end if;
  select id into v_user from auth.users where lower(email) = lower(p_email);
  if v_user is null then raise exception 'No user with that email'; end if;
  insert into public.memberships (org_id, user_id, role) values (p_org, v_user, p_role::public.member_role)
  on conflict (org_id, user_id) do update set role = excluded.role;
  perform public._mr_audit(p_org, 'system', p_org::text, 'member.added', 'Member added as ' || p_role);
end $$;

-- ---------------------------------------------------------------------------
-- Privileges: clients may execute only the public mr_* commands.
-- ---------------------------------------------------------------------------
revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.mr_is_member(uuid), public.mr_is_admin(uuid),
  public.mr_create_equipment(uuid, jsonb), public.mr_update_equipment(uuid, text, jsonb), public.mr_inspect_equipment(uuid, text, text, text),
  public.mr_reopen_inspection(uuid, text, text), public.mr_set_availability(uuid, text, text, text),
  public.mr_create_request(uuid, jsonb), public.mr_update_request(uuid, text, jsonb), public.mr_verify_request(uuid, text),
  public.mr_set_urgency(uuid, text, integer), public.mr_set_request_status(uuid, text, text, text),
  public.mr_record_match_run(uuid, jsonb), public.mr_approve_proposal(uuid, text), public.mr_reject_proposal(uuid, text, text),
  public.mr_unreject_proposal(uuid, text), public.mr_approve_override(uuid, text, text, text),
  public.mr_reserve_handoff(uuid, text, integer, text), public.mr_hand_off(uuid, text), public.mr_complete_handoff(uuid, text),
  public.mr_cancel_handoff(uuid, text, text), public.mr_expire_due(uuid), public.mr_add_member(uuid, text, text)
to authenticated;
-- mr_bootstrap_organization stays service-role only.
