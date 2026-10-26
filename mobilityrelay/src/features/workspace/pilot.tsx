'use client';

import { useBase } from '@/lib/data/base';
import { useWorkspace } from '@/lib/data/workspace';
import { getClient, rpc } from '@/lib/supabase/client';
import { useAsync } from '@/lib/use-async';
import { PageHeader, Skeleton, Stat } from '@/components/ui/primitives';
import { LoadError } from '@/components/load-error';

interface PilotMetrics {
  donations_received: number;
  equipment_approved: number;
  equipment_rejected: number;
  equipment_awaiting_inspection: number;
  equipment_withdrawn: number;
  requests_received: number;
  requests_verified: number;
  requests_open_unmatched: number;
  requests_cancelled: number;
  matches_approved: number;
  manual_overrides: number;
  handoffs_completed: number;
  handoffs_cancelled: number;
  handoffs_expired: number;
  median_days_request_to_handoff: number | null;
  equipment_utilization: number | null;
  cancellation_reasons: { reason: string; count: number }[];
}

/**
 * Pilot results: real, recorded outcomes for one organization, computed by the
 * database (mr_pilot_metrics) from its own records. Never simulated, never
 * shown for the demo.
 */
export default function PilotPage() {
  const base = useBase();
  if (base === '/demo')
    return (
      <>
        <PageHeader title="Pilot results" description="Real outcomes recorded by a participating organization." />
        <div className="max-w-2xl border-l-4 border-info bg-info-soft/50 px-5 py-4 text-lg">
          <p className="font-bold">Not available in the demo.</p>
          <p className="mt-1 text-ink-2">
            This page only ever shows real records from a verified organization’s workspace. The demo uses made-up data, so showing it here would look like real results. No pilot has run yet.
          </p>
        </div>
      </>
    );
  return <Live />;
}

function Live() {
  const { snapshot } = useWorkspace();
  const orgId = snapshot!.org.id;
  const q = useAsync(async () => {
    const sb = await getClient();
    if (!sb) throw new Error('not configured');
    return rpc<PilotMetrics>(sb, 'mr_pilot_metrics', { p_org: orgId, p_since: null });
  }, [orgId]);
  if (q.loading && !q.data) return <Skeleton className="h-64" />;
  if (q.error) return <LoadError onRetry={q.reload} />;
  const m = q.data!;
  const pct = (v: number | null) => (v == null ? 'Not enough data' : `${Math.round(v * 100)}%`);
  return (
    <>
      <PageHeader
        title="Pilot results"
        description={`${snapshot!.org.name}. Real outcomes counted from this organization’s own records, not simulations. Numbers are only as complete as the records staff keep.`}
      />
      <h2 className="text-xl font-bold">Equipment</h2>
      <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-4">
        <Stat label="Donations received" value={m.donations_received} />
        <Stat label="Approved after inspection" value={m.equipment_approved} sub={`${m.equipment_rejected} not approved · ${m.equipment_awaiting_inspection} waiting`} />
        <Stat label="Withdrawn" value={m.equipment_withdrawn} />
        <Stat label="Equipment utilization" value={pct(m.equipment_utilization)} sub="Handed on ÷ approved" />
      </div>
      <h2 className="mt-10 text-xl font-bold">Requests and handoffs</h2>
      <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-4">
        <Stat label="Requests received" value={m.requests_received} sub={`${m.requests_verified} verified`} />
        <Stat label="Matches approved by staff" value={m.matches_approved} sub={`${m.manual_overrides} manual overrides`} />
        <Stat label="Handoffs completed" value={m.handoffs_completed} tone={m.handoffs_completed ? 'accent' : undefined} sub={`${m.handoffs_cancelled} cancelled · ${m.handoffs_expired} expired`} />
        <Stat label="Median days, request to handoff" value={m.median_days_request_to_handoff == null ? '—' : m.median_days_request_to_handoff.toFixed(1)} sub={m.median_days_request_to_handoff == null ? 'No completed handoffs yet' : undefined} />
      </div>
      <div className="mt-10 grid gap-10 lg:grid-cols-2">
        <section aria-labelledby="unm-h">
          <h2 id="unm-h" className="text-xl font-bold">Still waiting</h2>
          <p className="mt-2 text-lg">{m.requests_open_unmatched} open request(s) have no equipment yet; {m.requests_cancelled} were cancelled.</p>
        </section>
        <section aria-labelledby="cr-h">
          <h2 id="cr-h" className="text-xl font-bold">Why handoffs were cancelled</h2>
          {m.cancellation_reasons.length ? (
            <table className="mt-2 w-full text-base">
              <caption className="sr-only">Cancellation reasons and counts</caption>
              <thead><tr className="border-b-2 border-line text-left"><th scope="col" className="py-2">Reason recorded</th><th scope="col" className="py-2 text-right">Count</th></tr></thead>
              <tbody>{m.cancellation_reasons.map((r) => <tr key={r.reason} className="border-b border-line"><td className="py-2">{r.reason}</td><td className="py-2 text-right tabular">{r.count}</td></tr>)}</tbody>
            </table>
          ) : (
            <p className="mt-2 text-lg text-ink-2">No cancellations recorded.</p>
          )}
        </section>
      </div>
    </>
  );
}
