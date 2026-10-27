'use client';

import { useBase } from '@/lib/data/base';
import Link from 'next/link';
import { useMemo } from 'react';
import { ArrowRight, ClipboardCheck, PlayCircle, ShieldCheck, Timer, UserCheck } from 'lucide-react';
import { Card, CardHeader, PageHeader, Stat } from '@/components/ui/primitives';
import { GroupedBars, SERIES } from '@/components/charts-lazy';
import { fmtDateTime, fmtMiles, pct, UrgencyBadge } from '@/components/status';
import { useWorkspace } from '@/lib/data/workspace';
import { engineInput } from '@/lib/domain/engine-adapter';
import { dashboardMetrics, runIsOutdated } from '@/lib/domain/selectors';
import { compareMethods } from '@/lib/engine';

export default function DashboardPage() {
  const base = useBase();
  const { snapshot, now } = useWorkspace();
  const s = snapshot!;
  const m = useMemo(() => dashboardMetrics(s, now), [s, now]);
  const live = useMemo(() => {
    const { items, requests, opts } = engineInput(s, now);
    return compareMethods(items, requests, opts);
  }, [s, now]);
  const outdated = runIsOutdated(s);
  const soon = s.handoffs.filter((h) => h.status === 'reserved' && h.reservedUntil && new Date(h.reservedUntil).getTime() - now.getTime() < 2 * 86400000);
  const handedOff = s.handoffs.filter((h) => h.status === 'handed_off');
  const approvedNotReserved = s.handoffs.filter((h) => h.status === 'approved');

  const actions = [
    m.pendingInspection > 0 && { icon: ClipboardCheck, text: `${m.pendingInspection} donated item${m.pendingInspection === 1 ? '' : 's'} awaiting inspection`, href: base + '/inventory?inspection=pending', cta: 'Inspect' },
    m.unverifiedRequests > 0 && { icon: UserCheck, text: `${m.unverifiedRequests} request${m.unverifiedRequests === 1 ? '' : 's'} need verification before matching`, href: base + '/requests?verification=unverified', cta: 'Verify' },
    (!m.latest || outdated) && { icon: PlayCircle, text: !m.latest ? 'No matching run yet for the current queue' : 'Inventory or requests changed since the last matching run', href: base + '/matching', cta: 'Run matching' },
    m.openProposals > 0 && !outdated && { icon: ShieldCheck, text: `${m.openProposals} proposed assignment${m.openProposals === 1 ? '' : 's'} awaiting a coordinator decision`, href: base + '/matching', cta: 'Review' },
    approvedNotReserved.length > 0 && { icon: Timer, text: `${approvedNotReserved.length} approved assignment${approvedNotReserved.length === 1 ? '' : 's'} need a pickup reservation`, href: base + '/handoffs', cta: 'Reserve' },
    soon.length > 0 && { icon: Timer, text: `${soon.length} reservation${soon.length === 1 ? '' : 's'} expire within 48 hours`, href: base + '/handoffs', cta: 'Open' },
    handedOff.length > 0 && { icon: ClipboardCheck, text: `${handedOff.length} handoff${handedOff.length === 1 ? '' : 's'} awaiting follow-up to complete`, href: base + '/handoffs', cta: 'Complete' },
  ].filter(Boolean) as { icon: typeof Timer; text: string; href: string; cta: string }[];

  const chart = m.byType.map((t) => ({ name: t.type.replace('Manual wheelchair', 'Manual chair'), Available: t.available, Requests: t.demand }));
  const recent = s.audit.slice(-8).reverse();
  const a = live.fcfsMetrics;
  const b = live.optMetrics;

  return (
    <>
      <PageHeader
        title="Coordinator dashboard"
        description={`${s.org.name}. Start with the tasks below. Every figure is computed from the current records.`}
      />

      <section aria-labelledby="next-h" className="mb-12">
        <h2 id="next-h" className="text-2xl font-bold tracking-tight text-ink">Needs your attention</h2>
        {actions.length ? (
          <ol className="mt-4 border-t-2 border-ink/70">
            {actions.map((x, i) => (
              <li key={x.text} className={`flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line py-4 ${i === 0 ? 'bg-accent-soft/40 -mx-3 px-3' : ''}`}>
                <x.icon className={`h-6 w-6 shrink-0 ${i === 0 ? 'text-accent' : 'text-ink-2'}`} aria-hidden />
                <span className="min-w-[12rem] flex-1 text-lg text-ink">
                  {i === 0 && <span className="mr-2 font-bold text-accent">Start here:</span>}
                  {x.text}
                </span>
                <Link href={x.href} className={i === 0 ? 'btn-primary' : 'btn-secondary'}>
                  {x.cta}
                  <ArrowRight className="h-5 w-5" aria-hidden />
                </Link>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-4 border-t-2 border-ink/70 pt-4 text-lg text-ink-2">Nothing needs attention right now. New donations and requests will appear here.</p>
        )}
      </section>

      <h2 className="sr-only">Key figures</h2>
      <div className="grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-4">
        <Stat label="Ready for matching" value={m.approvedAvailable} sub="Inspected, approved, available" href={base + "/inventory?inspection=approved&availability=available"} />
        <Stat label="Awaiting inspection" value={m.pendingInspection} tone={m.pendingInspection ? 'warn' : undefined} sub="Cannot be matched yet" href={base + "/inventory?inspection=pending"} />
        <Stat label="Requests waiting" value={m.activeRequests} sub={`${m.matchableRequests} verified · ${m.unverifiedRequests} to verify · ${m.highPriority.length} urgent`} href={base + "/requests"} />
        <Stat label="Handoffs" value={m.activeHandoffs} sub={`${m.completedHandoffs} completed · ${pct(m.utilization)} of approved items placed`} href={base + "/handoffs"} />
      </div>

      <div className="mt-12 grid gap-8">
        <Card aria-labelledby="cmp-h">
          <CardHeader
            id="cmp-h"
            title="Allocation comparison on current data"
            description="Both methods run on exactly the same approved equipment and verified requests, right now."
            actions={
              <Link href={base + "/compare"} className="text-sm font-medium text-accent hover:underline">
                Full comparison
              </Link>
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full text-base">
              <caption className="sr-only">First-come, first-served versus MobilityRelay on the current queue</caption>
              <thead>
                <tr className="border-b-2 border-line text-left text-ink">
                  <th scope="col" className="px-4 py-3 font-bold">
                    Measure
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-bold">
                    First-come
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-bold">
                    MobilityRelay
                  </th>
                </tr>
              </thead>
              <tbody className="tabular">
                {[
                  ['Requests filled', `${a.filled} of ${a.open}`, `${b.filled} of ${b.open}`, b.filled > a.filled],
                  ['Urgent requests filled', `${a.urgentFilled} of ${a.urgentTotal}`, `${b.urgentFilled} of ${b.urgentTotal}`, b.urgentFilled > a.urgentFilled],
                  ['Average distance per match', fmtMiles(a.avgMiles), fmtMiles(b.avgMiles), b.avgMiles < a.avgMiles - 1e-9],
                  ['Hard-constraint compliance', pct(a.compliance), pct(b.compliance), false],
                ].map(([k, x, y, win]) => (
                  <tr key={k as string} className="border-b border-line last:border-0">
                    <th scope="row" className="px-4 py-2.5 text-left font-normal text-ink-2">
                      {k}
                    </th>
                    <td className="px-4 py-2.5 text-right">{x}</td>
                    <td className="px-4 py-2.5 text-right font-bold text-ink">
                      {y}
                      {win ? <span className="ml-2 text-sm font-bold text-accent">better</span> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-line px-4 py-3 text-base text-ink-2">
            Computed on synthetic demo data in {(live.opt.ms + live.fcfs.ms).toFixed(1)} ms. A comparison, not a measurement of real-world impact.
          </p>
        </Card>

      </div>

      <div className="mt-8 grid gap-8 xl:grid-cols-2">
        <Card aria-labelledby="type-h">
          <CardHeader id="type-h" title="Supply and demand by equipment type" description="Approved, available items versus verified active requests that accept each type." />
          <div className="px-2 pt-3">
            <GroupedBars
              data={chart}
              label="Bar chart of available equipment and requests by type. The same figures are listed below."
              keys={[
                { key: 'Available', name: 'Available items', color: SERIES.opt },
                { key: 'Requests', name: 'Requests accepting type', color: SERIES.demand },
              ]}
            />
          </div>
          <ul className="grid grid-cols-1 gap-x-4 gap-y-1 border-t border-line px-4 py-3 text-base text-ink-2 sm:grid-cols-2">
            {m.byType.map((t) => (
              <li key={t.type}>
                <span className="text-ink">{t.type}:</span> {t.available} available, {t.demand} requests
              </li>
            ))}
          </ul>
        </Card>

        <div className="grid gap-8">
          <Card aria-labelledby="hp-h">
            <CardHeader id="hp-h" title="High-priority requests" description="Urgent and verified, longest waiting first." />
            {m.highPriority.length ? (
              <ul className="divide-y divide-line">
                {m.highPriority.slice(0, 5).map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-base">
                    <span className="font-mono text-sm text-ink-2">{r.id}</span>
                    <span className="font-medium">{r.pseudonym}</span>
                    <UrgencyBadge u={r.urgency} />
                    <span className="text-ink-2">{r.acceptedTypes.join(' or ')}</span>
                    <span className="ml-auto text-base text-ink-2">waiting {r.waiting} days</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 py-5 text-base text-ink-2">No urgent requests waiting.</p>
            )}
          </Card>
          <Card aria-labelledby="act-h">
            <CardHeader
              id="act-h"
              title="Recent activity"
              actions={
                <Link href={base + "/audit"} className="text-sm font-medium text-accent hover:underline">
                  Audit trail
                </Link>
              }
            />
            <ol className="divide-y divide-line">
              {recent.map((e) => (
                <li key={e.id} className="flex gap-3 px-4 py-3 text-base">
                  <time dateTime={e.at} className="w-32 shrink-0 text-sm text-ink-2">
                    {fmtDateTime(e.at)}
                  </time>
                  <span className="min-w-0 text-ink">{e.summary}</span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}
