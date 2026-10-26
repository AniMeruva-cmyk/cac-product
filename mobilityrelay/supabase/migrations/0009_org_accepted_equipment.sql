-- MobilityRelay 0009: equipment categories an organization accepts
--
-- Organizations differ in what they can store, inspect and hand on (many do
-- not take shower chairs, for example). Admins choose the accepted types; the
-- database refuses donations and requests for other types, whichever client
-- sends them. Default: every type (unchanged behaviour for existing orgs).
--
-- Rollback: drop the two triggers, their function and mr_set_accepted_equipment,
-- then: alter table public.organizations drop column accepted_equipment;

alter table public.organizations
  add column if not exists accepted_equipment public.equipment_type[] not null
    default array['Manual wheelchair', 'Transport chair', 'Rollator', 'Walker', 'Knee scooter', 'Shower chair']::public.equipment_type[];

create or replace function public.mr_set_accepted_equipment(p_org uuid, p_types text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.mr_is_admin(p_org) then raise exception 'Only organization administrators can change settings' using errcode = '42501'; end if;
  if p_types is null or cardinality(p_types) = 0 then raise exception 'Accept at least one type of equipment'; end if;
  update public.organizations set accepted_equipment = p_types::public.equipment_type[] where id = p_org;
  perform public._mr_audit(p_org, 'system', p_org::text, 'org.accepted_equipment', 'Accepted equipment set to: ' || array_to_string(p_types, ', '));
end $$;

create or replace function public._mr_tg_accepted_equipment() returns trigger
language plpgsql security definer set search_path = public as $$
declare acc public.equipment_type[];
begin
  select accepted_equipment into acc from public.organizations where id = new.org_id;
  if tg_table_name = 'equipment' then
    if not (new.type = any(acc)) then
      raise exception 'This organization does not accept % donations. Choose another organization or another item.', new.type;
    end if;
  else
    if not (new.accepted_types && acc) then
      raise exception 'This organization does not provide any of the equipment types requested.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists mr_equipment_accepted on public.equipment;
create trigger mr_equipment_accepted before insert on public.equipment for each row execute function public._mr_tg_accepted_equipment();
drop trigger if exists mr_request_accepted on public.requests;
create trigger mr_request_accepted before insert on public.requests for each row execute function public._mr_tg_accepted_equipment();

revoke all on function public._mr_tg_accepted_equipment() from public, anon, authenticated;
revoke all on function public.mr_set_accepted_equipment(uuid, text[]) from public, anon;
grant execute on function public.mr_set_accepted_equipment(uuid, text[]) to authenticated;
