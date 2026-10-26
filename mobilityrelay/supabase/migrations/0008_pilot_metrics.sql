-- MobilityRelay 0008: pilot metrics from recorded outcomes
--
-- Computes an organization's real operating numbers from its own records:
-- nothing simulated, nothing estimated. Members of the organization only.
-- Every figure comes from rows staff created through the normal workflow, so
-- the numbers are only as complete as the records.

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
  days as (select extract(epoch from (handed_at - submitted_at)) / 86400.0 as d from done where handed_at is not null)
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

revoke all on function public.mr_pilot_metrics(uuid, timestamptz) from public, anon;
grant execute on function public.mr_pilot_metrics(uuid, timestamptz) to authenticated;
