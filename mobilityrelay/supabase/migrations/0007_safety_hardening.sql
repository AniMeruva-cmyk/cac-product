-- MobilityRelay 0007: safety hardening
--
-- 1. Close the checklist bypass. The original mr_inspect_equipment (0002,
--    patched in 0004 only for rollators) could still approve any other item
--    without the type-specific checklist. Approval now requires
--    mr_record_inspection; the old function can only reject.
-- 2. Stale proposals are detected by triggers, not only by the RPCs that
--    happen to call _mr_stale. Any change to an item or request field that
--    matching depends on invalidates its open proposals, whichever code path
--    made the change (defense in depth for future functions).
-- 3. Proposal decisions carry the reviewer's user id, not only a display name.
--
-- Rollback: re-run 0004_safety.sql's mr_inspect_equipment definition and drop
-- the two triggers and their functions.

-- 1 -------------------------------------------------------------------------
create or replace function public.mr_inspect_equipment(p_org uuid, p_id text, p_outcome text, p_notes text) returns text
language plpgsql security definer set search_path = public as $$
begin
  perform public._mr_require_member(p_org);
  if p_outcome = 'approved' then
    raise exception 'Approval needs the inspection checklist. Use the inspection form (mr_record_inspection).';
  end if;
  return public.mr_record_inspection(p_org, p_id, p_outcome, p_notes, null);
end $$;

-- 2 -------------------------------------------------------------------------
-- Fields that do not affect eligibility or ranking are ignored, so editing a
-- note or a timestamp does not invalidate a coordinator's review.
create or replace function public._mr_stale_quiet(p_org uuid, p_equipment text, p_request text, p_notify boolean) returns void
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update public.proposed_matches set status = 'stale'
  where org_id = p_org and status = 'proposed'
    and ((p_equipment is not null and equipment_id = p_equipment) or (p_request is not null and request_id = p_request));
  get diagnostics n = row_count;
  if n > 0 and p_notify then
    perform public._mr_notify_org(p_org, 'match.stale', 'Matching needs to be re-run',
      n || ' proposed match(es) changed because ' || coalesce(p_equipment, p_request) || ' was edited. Re-run matching before approving.', '/org/matching');
  end if;
end $$;

-- Reserving or handing off an item (or request) is the approval itself, so it
-- invalidates other open proposals for it silently instead of notifying.
create or replace function public._mr_tg_equipment_stale() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (to_jsonb(new) - array['updated_at', 'notes', 'description', 'brand', 'model', 'pickup_address', 'available_from'])
     is distinct from (to_jsonb(old) - array['updated_at', 'notes', 'description', 'brand', 'model', 'pickup_address', 'available_from']) then
    perform public._mr_stale_quiet(new.org_id, new.id, null, new.availability not in ('reserved', 'handed_off'));
  end if;
  return new;
end $$;

create or replace function public._mr_tg_request_stale() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (to_jsonb(new) - array['updated_at', 'notes', 'pseudonym'])
     is distinct from (to_jsonb(old) - array['updated_at', 'notes', 'pseudonym']) then
    perform public._mr_stale_quiet(new.org_id, null, new.id, new.status not in ('reserved', 'fulfilled'));
  end if;
  return new;
end $$;

drop trigger if exists mr_equipment_stale on public.equipment;
create trigger mr_equipment_stale after update on public.equipment for each row execute function public._mr_tg_equipment_stale();
drop trigger if exists mr_request_stale on public.requests;
create trigger mr_request_stale after update on public.requests for each row execute function public._mr_tg_request_stale();

-- 3 -------------------------------------------------------------------------
alter table public.proposed_matches add column if not exists decided_by_id uuid;
create or replace function public._mr_tg_proposal_reviewer() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('approved', 'rejected') and old.status is distinct from new.status then
    new.decided_by_id := auth.uid();
  end if;
  return new;
end $$;
drop trigger if exists mr_proposal_reviewer on public.proposed_matches;
create trigger mr_proposal_reviewer before update on public.proposed_matches for each row execute function public._mr_tg_proposal_reviewer();

revoke all on function public._mr_stale_quiet(uuid, text, text, boolean), public._mr_tg_equipment_stale(), public._mr_tg_request_stale(), public._mr_tg_proposal_reviewer() from public, anon, authenticated;
revoke all on function public.mr_inspect_equipment(uuid, text, text, text) from public, anon;
grant execute on function public.mr_inspect_equipment(uuid, text, text, text) to authenticated;
