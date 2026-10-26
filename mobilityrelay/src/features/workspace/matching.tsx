'use client';

import { useBase } from '@/lib/data/base';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, Check, PlayCircle, X } from 'lucide-react';
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader, Segmented, Stat, cn } from '@/components/ui/primitives';
import { ConfirmDialog } from '@/components/ui/dialog';
import { CheckMark, fmtDateTime, fmtMiles, UrgencyBadge } from '@/components/status';
import { ImpactExplorer } from '@/components/matching/impact-explorer';
import { WhatIf } from '@/components/matching/what-if';
import { useWorkspace } from '@/lib/data/workspace';
import { engineInput } from '@/lib/domain/engine-adapter';
import { latestRun, runIsOutdated } from '@/lib/domain/selectors';
import type { Proposal } from '@/lib/domain/types';
import { checkCompatibility, explainMatch, explainUnmatched, type AllocationResult } from '@/lib/engine';

type Selection = { kind: 'proposal'; id: string } | { kind: 'request'; id: string } | { kind: 'item'; id: string } | null;

export default function MatchingPage() {
  const { snapshot, now, run } = useWorkspace();
  const s = snapshot!;
  const runRec = latestRun(s);
  const outdated = runIsOutdated(s);
  const input = useMemo(() => engineInput(s, now), [s, now]);
  const [sel, setSel] = useState<Selection>(null);
  const [left, setLeft] = useState<'requests' | 'equipment'>('requests');
  const [filter, setFilter] = useState<'proposed' | 'all'>('proposed');
  const [running, setRunning] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const reqById = useMemo(() => new Map(s.requests.map((r) => [r.id, r])), [s.requests]);
  const eqById = useMemo(() => new Map(s.equipment.map((e) => [e.id, e])), [s.equipment]);
  const engReq = useMemo(() => new Map(input.requests.map((r) => [r.id, r])), [input]);

  const proposals = useMemo(() => {
    if (!runRec) return [];
    return runRec.proposals
      .filter((p) => filter === 'all' || p.status === 'proposed')
      .slice()
      .sort((a, b) => {
        const ra = engReq.get(a.requestId);
        const rb = engReq.get(b.requestId);
        return (rb?.urgency ?? 0) - (ra?.urgency ?? 0) || (rb?.waitingDays ?? 0) - (ra?.waitingDays ?? 0) || a.id.localeCompare(b.id);
      });
  }, [runRec, filter, engReq]);

  // Reconstruct the run as an AllocationResult for explanations.
  const asResult: AllocationResult | null = useMemo(
    () =>
      runRec
        ? {
            method: 'optimized',
            mode: runRec.mode,
            matches: runRec.proposals.filter((p) => p.status !== 'rejected').map((p) => ({ itemId: p.equipmentId, requestId: p.requestId, miles: p.miles, cost: p.cost })),
            unmatchedRequestIds: runRec.unmatchedRequestIds,
            unusedItemIds: runRec.unusedEquipmentIds,
            fillReward: runRec.fillReward,
            matrixSize: 0,
            ms: runRec.ms,
          }
        : null,
    [runRec],
  );

  useEffect(() => {
    if (sel && window.matchMedia('(max-width: 1535px)').matches) panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [sel]);

  const doRun = async () => {
    setRunning(true);
    await run({ type: 'match.run' });
    setRunning(false);
    setSel(null);
  };

  const openReqs = input.requests.filter((r) => r.open).sort((a, b) => b.urgency - a.urgency || b.waitingDays - a.waitingDays);
  const eligible = input.items.filter((i) => i.eligible);
  const matchedReq = new Map(runRec?.proposals.filter((p) => p.status === 'proposed' || p.status === 'approved').map((p) => [p.requestId, p]) ?? []);
  const matchedItem = new Map(runRec?.proposals.filter((p) => p.status === 'proposed' || p.status === 'approved').map((p) => [p.equipmentId, p]) ?? []);

  return (
    <>
      <PageHeader
        title="Matching workspace"
        description="The optimizer assigns all eligible equipment across the whole waiting list at once. Every proposal is explained, and nothing is reserved until a coordinator approves it."
        actions={
          <Button variant="primary" size="lg" icon={<PlayCircle className="h-5 w-5" aria-hidden />} onClick={doRun} loading={running}>
            {runRec ? 'Rerun matching' : 'Run matching'}
          </Button>
        }
      />

      <section aria-label="Matching summary" className="mb-8 grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4">
        <Stat label="Requests waiting" value={openReqs.length} sub="Verified and open" />
        <Stat label="Eligible equipment" value={eligible.length} sub="Inspected, approved, available" />
        <Stat label="People who can be matched" value={runRec ? runRec.metrics.filled : '—'} sub={runRec ? `First come would match ${runRec.fcfsMetrics.filled}` : 'Run matching to find out'} tone={runRec ? 'accent' : undefined} />
        <div className="border-t-2 border-accent pt-3 pb-2">
          <div className="text-base font-medium text-ink-2">Next step</div>
          <p className="mt-1 text-lg font-bold text-ink">
            {!runRec ? 'Run matching' : outdated ? 'Rerun matching: data changed' : runRec.proposals.filter((p) => p.status === 'proposed').length > 0 ? `Review ${runRec.proposals.filter((p) => p.status === 'proposed').length} proposed match${runRec.proposals.filter((p) => p.status === 'proposed').length === 1 ? '' : 'es'}` : 'All proposals decided'}
          </p>
        </div>
      </section>

      {runRec && (
        <div className={cn('mb-6 flex flex-wrap items-center gap-x-4 gap-y-1 rounded border px-4 py-3 text-base', outdated ? 'border-warn/40 bg-warn-soft text-warn' : 'border-line bg-surface text-ink-2')} role="status">
          {outdated && <AlertTriangle className="h-4 w-4" aria-hidden />}
          <span>
            <span className="font-bold text-ink">{runRec.id}</span> · {fmtDateTime(runRec.at)} · {runRec.proposals.length} proposed for {runRec.metrics.open} open requests (first-come would fill {runRec.fcfsMetrics.filled}) · solved in {runRec.ms.toFixed(1)} ms · {distanceLabel(runRec.proposals)}
          </span>
          {outdated && <span className="font-medium">Data changed since this run. Rerun before approving more.</span>}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)] 2xl:grid-cols-[280px_minmax(0,1fr)_400px]">
        {/* Left: pool */}
        <Card className="self-start" aria-labelledby="pool-h">
          <div className="border-b border-line px-4 py-3">
            <h2 id="pool-h" className="mb-2 text-base font-bold">
              Matching pool
            </h2>
            <Segmented
              label="Show"
              size="sm"
              value={left}
              onChange={setLeft}
              options={[
                { value: 'requests', label: `Requests (${openReqs.length})` },
                { value: 'equipment', label: `Equipment (${eligible.length})` },
              ]}
            />
          </div>
          <ul className="max-h-[560px] divide-y divide-line overflow-y-auto">
            {left === 'requests'
              ? openReqs.map((r) => {
                  const p = matchedReq.get(r.id);
                  const active = (sel?.kind === 'request' && sel.id === r.id) || (sel?.kind === 'proposal' && p?.id === sel.id);
                  return (
                    <li key={r.id}>
                      <button type="button" onClick={() => setSel(p ? { kind: 'proposal', id: p.id } : { kind: 'request', id: r.id })} className={cn('w-full px-4 py-2 text-left text-sm hover:bg-sunken', active && 'bg-accent-soft')} aria-pressed={active}>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-ink-2">{r.id}</span>
                          <span className="font-medium">{reqById.get(r.id)?.pseudonym}</span>
                          {r.urgency > 1 && <UrgencyBadge u={r.urgency} />}
                        </div>
                        <div className="text-xs text-ink-3">
                          {r.waitingDays} d · {runRec ? (p ? `→ ${p.equipmentId}` : 'unmatched') : 'not run yet'}
                        </div>
                      </button>
                    </li>
                  );
                })
              : eligible.map((i) => {
                  const p = matchedItem.get(i.id);
                  const active = (sel?.kind === 'item' && sel.id === i.id) || (sel?.kind === 'proposal' && p?.id === sel.id);
                  return (
                    <li key={i.id}>
                      <button type="button" onClick={() => setSel(p ? { kind: 'proposal', id: p.id } : { kind: 'item', id: i.id })} className={cn('w-full px-4 py-2 text-left text-sm hover:bg-sunken', active && 'bg-accent-soft')} aria-pressed={active}>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-ink-2">{i.id}</span>
                          <span className="font-medium">{i.type}</span>
                        </div>
                        <div className="text-xs text-ink-3">
                          {i.weightLimit} lb{i.seatWidth ? ` · ${i.seatWidth}"` : ''} · {i.region} · {runRec ? (p ? `→ ${p.requestId}` : 'unused') : 'not run yet'}
                        </div>
                      </button>
                    </li>
                  );
                })}
          </ul>
        </Card>

        {/* Main: proposals */}
        <div className="min-w-0 space-y-5">
          <Card aria-labelledby="prop-h">
            <CardHeader
              id="prop-h"
              title="Proposed allocation"
              description={runRec ? 'Sorted by urgency, then waiting time. Select a row to see why.' : undefined}
              actions={
                runRec && (
                  <Segmented
                    label="Proposal filter"
                    size="sm"
                    value={filter}
                    onChange={setFilter}
                    options={[
                      { value: 'proposed', label: 'Awaiting decision' },
                      { value: 'all', label: 'All' },
                    ]}
                  />
                )
              }
            />
            {!runRec ? (
              <EmptyState
                title="No matching run yet"
                icon={<PlayCircle className="h-8 w-8" aria-hidden />}
                action={
                  <Button variant="primary" onClick={doRun} loading={running}>
                    Run matching
                  </Button>
                }
              >
                The engine will consider {eligible.length} approved, available items and {openReqs.length} verified requests together.
              </EmptyState>
            ) : proposals.length === 0 ? (
              <EmptyState title={filter === 'proposed' ? 'No proposals awaiting a decision' : 'This run produced no proposals'}>
                {filter === 'proposed' ? 'Every proposal in this run has been approved, rejected or superseded. Rerun matching to include the latest data.' : 'No eligible item fits any open request.'}
              </EmptyState>
            ) : (
              <ul className="divide-y divide-line" aria-label="Proposals">
                {proposals.map((p) => (
                  <ProposalRow key={p.id} p={p} selected={sel?.kind === 'proposal' && sel.id === p.id} onSelect={() => setSel({ kind: 'proposal', id: p.id })} />
                ))}
              </ul>
            )}
          </Card>

          {runRec && (
            <div className="grid gap-5 lg:grid-cols-2">
              <Card aria-labelledby="unm-h">
                <CardHeader id="unm-h" title={`Unmatched requests (${runRec.unmatchedRequestIds.length})`} description="Select one to see why and to test a manual assignment." />
                {runRec.unmatchedRequestIds.length ? (
                  <ul className="max-h-72 divide-y divide-line overflow-y-auto">
                    {runRec.unmatchedRequestIds.map((id) => {
                      const r = reqById.get(id);
                      const er = engReq.get(id);
                      return (
                        <li key={id}>
                          <button type="button" onClick={() => setSel({ kind: 'request', id })} className={cn('flex w-full flex-wrap items-center gap-2 px-4 py-2 text-left text-sm hover:bg-sunken', sel?.kind === 'request' && sel.id === id && 'bg-accent-soft')}>
                            <span className="font-mono text-ink-2">{id}</span>
                            <span className="font-medium">{r?.pseudonym}</span>
                            {er && <UrgencyBadge u={er.urgency} />}
                            <span className="text-ink-3">{r?.acceptedTypes.join(' or ')}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="px-4 py-4 text-sm text-ink-2">Every open request received a proposal.</p>
                )}
              </Card>
              <Card aria-labelledby="unu-h">
                <CardHeader id="unu-h" title={`Unused equipment (${runRec.unusedEquipmentIds.length})`} description="Approved items no open request can use, or that were not needed." />
                {runRec.unusedEquipmentIds.length ? (
                  <ul className="max-h-72 divide-y divide-line overflow-y-auto">
                    {runRec.unusedEquipmentIds.map((id) => {
                      const e = eqById.get(id);
                      return (
                        <li key={id}>
                          <button type="button" onClick={() => setSel({ kind: 'item', id })} className={cn('flex w-full flex-wrap items-center gap-2 px-4 py-2 text-left text-sm hover:bg-sunken', sel?.kind === 'item' && sel.id === id && 'bg-accent-soft')}>
                            <span className="font-mono text-ink-2">{id}</span>
                            <span className="font-medium">{e?.type}</span>
                            <span className="text-ink-3">
                              {e?.weightCapacity} lb{e?.seatWidth ? ` · ${e.seatWidth}"` : ''} · {e?.region}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="px-4 py-4 text-sm text-ink-2">Every eligible item was proposed.</p>
                )}
              </Card>
            </div>
          )}
          <WhatIf />
        </div>

        {/* Right: explanation */}
        <div ref={panelRef} className="scroll-mt-24 lg:col-span-2 2xl:col-span-1 2xl:sticky 2xl:top-20 2xl:self-start">
          <Card aria-labelledby="exp-h" className="2xl:max-h-[calc(100vh-6rem)] 2xl:overflow-y-auto">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 id="exp-h" className="text-base font-bold">
                Explanation
              </h2>
              {sel && (
                <button type="button" onClick={() => setSel(null)} className="inline-flex items-center gap-1 rounded text-sm text-ink-2 hover:text-ink">
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                  Clear
                </button>
              )}
            </div>
            <div className="p-4" aria-live="polite">
              {!sel || !asResult ? (
                <p className="text-sm text-ink-2">{runRec ? 'Select a proposal, an unmatched request or an unused item.' : 'Run matching to see proposals and their explanations.'}</p>
              ) : sel.kind === 'proposal' ? (
                <ProposalExplanation proposalId={sel.id} result={asResult} />
              ) : sel.kind === 'request' ? (
                <UnmatchedExplanation requestId={sel.id} result={asResult} />
              ) : (
                <ItemExplanation itemId={sel.id} />
              )}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

/** How distances in a run were measured, so estimates are never mistaken for road distances. */
function distanceLabel(ps: Proposal[]): string {
  const est = ps.filter((p) => p.cost.distanceEstimated !== false).length;
  if (!ps.length || est === ps.length) return 'distances are straight-line estimates';
  if (est === 0) return 'distances are road distances';
  return `${ps.length - est} road distances, ${est} straight-line estimates`;
}

function ProposalRow({ p, selected, onSelect }: { p: Proposal; selected: boolean; onSelect: () => void }) {
  const { snapshot, now } = useWorkspace();
  const r = snapshot!.requests.find((x) => x.id === p.requestId);
  const e = snapshot!.equipment.find((x) => x.id === p.equipmentId);
  if (!r || !e) return null;
  const waiting = Math.max(0, Math.floor((now.getTime() - new Date(r.submittedAt).getTime()) / 86400000));
  return (
    <li>
      <button type="button" onClick={onSelect} aria-pressed={selected} className={cn('grid w-full gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-sunken/70 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]', selected && 'bg-accent-soft hover:bg-accent-soft')}>
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-1.5 text-sm">
            <span className="font-mono text-sm text-ink-2">{r.id}</span>
            <span className="font-medium">{r.pseudonym}</span>
            <UrgencyBadge u={r.urgency} />
          </span>
          <span className="block text-xs text-ink-3">
            waiting {waiting} d · needs ≥ {r.weightRequirement} lb{r.seatWidth ? ` · ${r.seatWidth}"` : ''} · {r.region}
          </span>
        </span>
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-1.5 text-sm">
            <span className="text-ink-3" aria-hidden>
              ←
            </span>
            <span className="font-mono text-sm text-ink-2">{e.id}</span>
            <span className="font-medium">{e.type}</span>
          </span>
          <span className="block text-xs text-ink-3">
            {e.weightCapacity} lb{e.seatWidth ? ` · ${e.seatWidth}"` : ''} · {e.region} · {fmtMiles(p.miles)}
          </span>
        </span>
        <span className="flex items-center gap-2 sm:justify-end">
          {p.status === 'proposed' ? <Badge tone="outline">Proposed</Badge> : p.status === 'approved' ? <Badge tone="accent" icon={<Check className="h-3 w-3" aria-hidden />}>Approved</Badge> : p.status === 'rejected' ? <Badge tone="danger" icon={<X className="h-3 w-3" aria-hidden />}>Rejected</Badge> : <Badge>Superseded</Badge>}
        </span>
      </button>
    </li>
  );
}

function ProposalExplanation({ proposalId, result }: { proposalId: string; result: AllocationResult }) {
  const base = useBase();
  const { snapshot, now, run } = useWorkspace();
  const input = useMemo(() => engineInput(snapshot!, now), [snapshot, now]);
  const [reject, setReject] = useState(false);
  const run0 = latestRun(snapshot!);
  const p = run0?.proposals.find((x) => x.id === proposalId);
  if (!p) return <p className="text-sm text-ink-2">This proposal is no longer in the latest run.</p>;
  const r = snapshot!.requests.find((x) => x.id === p.requestId)!;
  const e = snapshot!.equipment.find((x) => x.id === p.equipmentId)!;
  const match = { itemId: p.equipmentId, requestId: p.requestId, miles: p.miles, cost: p.cost };
  // Live checks against CURRENT data (catches anything that changed after the run).
  const ei = input.items.find((x) => x.id === p.equipmentId)!;
  const er = input.requests.find((x) => x.id === p.requestId)!;
  const liveChecks = p.status === 'proposed' ? checkCompatibility(ei, er, input.opts.vetoedPairs) : null;
  let exp: ReturnType<typeof explainMatch> | null = null;
  try {
    exp = explainMatch(match, input.items, input.requests, result, input.opts);
  } catch {
    exp = null;
  }
  const c = p.cost;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold text-ink-2">Proposed assignment</p>
        <p className="mt-1 text-lg font-bold">
          {e.id} {e.type} → {r.id} ({r.pseudonym})
        </p>
        <p className="text-base text-ink-2">
          {fmtMiles(p.miles)} {p.cost.distanceEstimated === false ? 'by road' : 'straight-line estimate'}, {e.region} to {r.region}
        </p>
      </div>

      <section aria-labelledby="hc-h">
        <h3 id="hc-h" className="text-base font-bold">
          1. Hard requirements: all must pass
        </h3>
        <p className="mb-2 text-sm text-ink-2">{liveChecks ? 'Re-checked against the current records just now.' : 'As recorded when this decision was made.'} The database checks these again when you approve.</p>
        <ul className="space-y-1.5">
          {(liveChecks?.checks ?? exp?.checks ?? []).map((ch) => (
            <li key={ch.key} className="flex gap-2 text-base">
              <CheckMark pass={ch.pass} />
              <span>
                <span className="font-medium text-ink">{ch.label}</span>
                <span className="block text-sm text-ink-2">{ch.detail}</span>
              </span>
            </li>
          ))}
        </ul>
        {liveChecks && !liveChecks.compatible && <p className="mt-2 text-base font-bold text-danger">This pairing no longer qualifies. Rerun matching.</p>}
      </section>

      {exp && exp.notChecked.length > 0 && (
        <section aria-labelledby="nc-h">
          <h3 id="nc-h" className="text-base font-bold">2. Not checked by the engine</h3>
          <p className="mb-2 text-sm text-ink-2">Not failures: the request did not state these, or the item’s measurement is not recorded.</p>
          <ul className="list-disc space-y-1 pl-5 text-base text-ink">
            {exp.notChecked.map((x) => <li key={x}>{x}</li>)}
          </ul>
        </section>
      )}

      {exp && (
        <section aria-labelledby="why-h">
          <h3 id="why-h" className="mb-2 text-base font-bold">
            3. Why this pairing, and who else it affects
          </h3>
          <ul className="list-disc space-y-1 pl-5 text-base text-ink">
            {exp.rationale.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          {exp.alternativeItems.length > 0 && (
            <p className="mt-2 text-sm text-ink-2">
              Other compatible items for {r.id}: {exp.alternativeItems.map((a) => `${a.itemId}${a.usedByRequestId ? ` (→ ${a.usedByRequestId})` : ' (unused)'}`).join(', ')}
            </p>
          )}

      <section aria-labelledby="sc-h">
        <h3 id="sc-h" className="text-base font-bold">
          4. Secondary preferences: the score
        </h3>
        <p className="mb-2 text-sm text-ink-2">Used only to choose between plans that already help the same, largest number of people. Lower cost is preferred.</p>
        <table className="w-full text-sm tabular">
          <caption className="sr-only">Cost terms for this assignment</caption>
          <tbody>
            {[
              ['Fill reward (any valid match)', `−${c.fillReward.toLocaleString()}`],
              [`Urgency: ${['', 'Routine', 'Soon', 'Urgent'][r.urgency]} × 120`, `−${c.urgencyReward}`],
              [`Waiting: ${Math.round(c.waitingReward / 2)} days × 2`, `−${c.waitingReward}`],
              [`Distance: ${c.miles.toFixed(1)} mi × 1`, `+${c.distancePenalty.toFixed(1)}`],
              [`Seat fit: ${c.seatDiff}" × 4`, `+${c.fitPenalty}`],
            ].map(([k, v]) => (
              <tr key={k} className="border-b border-line">
                <th scope="row" className="py-1.5 text-left font-normal text-ink-2">
                  {k}
                </th>
                <td className="py-1.5 text-right">{v}</td>
              </tr>
            ))}
            <tr>
              <th scope="row" className="py-1.5 text-left font-bold">
                Pair cost
              </th>
              <td className="py-1.5 text-right font-bold">{c.total.toFixed(1)}</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-1.5 text-sm text-ink-2">Weights are policy choices made by people, documented on the Methodology page. They are not a measure of medical need.</p>
      </section>

        </section>
      )}

      {exp && p.status === 'proposed' && (
        <section aria-labelledby="cf-h" className="border-l-4 border-accent bg-accent-soft/40 px-4 py-3">
          <h3 id="cf-h" className="text-base font-bold">5. Before you approve, a person confirms</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-base text-ink">
            {exp.confirmBeforeHandoff.map((x) => <li key={x}>{x}</li>)}
          </ul>
        </section>
      )}

      {p.status === 'proposed' && (
        <div className="flex flex-wrap gap-3">
          <Button variant="primary" size="lg" icon={<Check className="h-5 w-5" aria-hidden />} onClick={() => run({ type: 'proposal.approve', proposalId: p.id })} disabled={liveChecks ? !liveChecks.compatible : false}>
            Approve assignment
          </Button>
          <Button variant="danger" size="lg" icon={<X className="h-5 w-5" aria-hidden />} onClick={() => setReject(true)}>
            Reject
          </Button>
        </div>
      )}
      {p.status === 'approved' && (
        <p className="text-sm text-ink-2">
          Approved.{' '}
          <Link href={base + "/handoffs"} className="font-medium text-accent hover:underline">
            Continue in Handoffs
          </Link>
        </p>
      )}

      <section aria-labelledby="imp-h" className="border-t border-line pt-4">
        <h3 id="imp-h" className="mb-1 text-sm font-bold">
          Assignment Impact Explorer
        </h3>
        <p className="mb-3 text-xs text-ink-2">Test a manual choice for {r.id} and see who else it would affect before committing.</p>
        <ImpactExplorer requestId={r.id} />
      </section>

      <ConfirmDialog
        open={reject}
        onOpenChange={setReject}
        title={`Reject ${e.id} → ${r.id}?`}
        description="The pairing is excluded from future runs (you can undo this right after). Rerun matching to get a new proposal for both."
        confirmLabel="Reject proposal"
        tone="danger"
        requireReason
        onConfirm={async (reason) => !!(await run({ type: 'proposal.reject', proposalId: p.id, reason }, { undo: { type: 'proposal.unreject', proposalId: p.id } }))}
      />
    </div>
  );
}

function UnmatchedExplanation({ requestId, result }: { requestId: string; result: AllocationResult }) {
  const { snapshot, now } = useWorkspace();
  const input = useMemo(() => engineInput(snapshot!, now), [snapshot, now]);
  const r = snapshot!.requests.find((x) => x.id === requestId);
  if (!r) return null;
  const er = input.requests.find((x) => x.id === requestId)!;
  if (!er.open) return <p className="text-sm text-ink-2">{r.id} is no longer open for matching ({r.status}).</p>;
  const why = explainUnmatched(requestId, input.items, input.requests, result, input.opts);
  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-ink-3">Unmatched request</p>
        <p className="mt-1 text-base font-bold">
          {r.id} ({r.pseudonym})
        </p>
        <p className="text-sm text-ink-2">
          {r.acceptedTypes.join(' or ')} · ≥ {r.weightRequirement} lb{r.seatWidth ? ` · ${r.seatWidth}"` : ''} · {r.region}
        </p>
        <div className="mt-1">
          <UrgencyBadge u={r.urgency} />
        </div>
      </div>
      {why.kind === 'no-compatible-item' ? (
        <div className="text-sm">
          <p className="font-medium text-ink">No approved, available item meets this request’s hard requirements.</p>
          {why.nearMisses.length > 0 ? (
            <ul className="mt-2 space-y-1 text-ink-2">
              {why.nearMisses.map((n) => (
                <li key={n.itemId}>
                  <span className="font-mono">{n.itemId}</span>: {n.failed.join('; ')}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-ink-2">There is no eligible item of an accepted type.</p>
          )}
          <p className="mt-2 text-ink-3">It will be considered again automatically when suitable equipment is approved.</p>
        </div>
      ) : (
        <div className="text-sm">
          <p className="font-medium text-ink">Compatible items exist, but filling this request would mean another request goes unfilled or a higher-priority request waits.</p>
          <ul className="mt-2 space-y-1 text-ink-2">
            {why.holders.map((h) => {
              const other = snapshot!.requests.find((x) => x.id === h.requestId);
              return (
                <li key={h.itemId}>
                  <span className="font-mono">{h.itemId}</span> is proposed for {h.requestId} ({other?.pseudonym}, {['', 'routine', 'soon', 'urgent'][other?.urgency ?? 1]})
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <section className="border-t border-line pt-4" aria-labelledby="imp2-h">
        <h3 id="imp2-h" className="mb-1 text-sm font-bold">
          Assignment Impact Explorer
        </h3>
        <p className="mb-3 text-xs text-ink-2">What would happen if you reserved an item for {r.id} anyway?</p>
        <ImpactExplorer requestId={r.id} />
      </section>
    </div>
  );
}

function ItemExplanation({ itemId }: { itemId: string }) {
  const { snapshot } = useWorkspace();
  const e = snapshot!.equipment.find((x) => x.id === itemId);
  if (!e) return null;
  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-ink-3">Unused item</p>
        <p className="mt-1 text-base font-bold">
          {e.id} {e.type}
        </p>
        <p className="text-sm text-ink-2">
          {e.weightCapacity} lb{e.seatWidth ? ` · ${e.seatWidth}"` : ''} · {e.region}
        </p>
      </div>
      <section className="border-t border-line pt-4" aria-labelledby="imp3-h">
        <h3 id="imp3-h" className="mb-1 text-sm font-bold">
          Assignment Impact Explorer
        </h3>
        <p className="mb-3 text-xs text-ink-2">Which requests could use {e.id}, and what would assigning it change?</p>
        <ImpactExplorer itemId={e.id} />
      </section>
    </div>
  );
}
