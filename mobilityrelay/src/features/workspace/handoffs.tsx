'use client';

import { useBase } from '@/lib/data/base';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Check, PackageCheck, X } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Field, Input, PageHeader, Textarea, cn } from '@/components/ui/primitives';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { fmtDateTime, fmtMiles, HandoffBadge, UrgencyBadge } from '@/components/status';
import { useWorkspace } from '@/lib/data/workspace';
import { latestRun } from '@/lib/domain/selectors';
import { HANDOFF_STATUS_LABEL, type Handoff, type HandoffStatus } from '@/lib/domain/types';
import { useInitialQuery } from '@/lib/use-query';

type View = 'proposed' | 'approved' | 'reserved' | 'handed_off' | 'completed' | 'closed';
const VIEWS: { v: View; label: string }[] = [
  { v: 'proposed', label: '1. Proposed' },
  { v: 'approved', label: '2. Coordinator approved' },
  { v: 'reserved', label: '3. Reserved' },
  { v: 'handed_off', label: '4. Handed off' },
  { v: 'completed', label: '5. Completed' },
  { v: 'closed', label: 'Cancelled / expired' },
];

export default function HandoffsPage() {
  const base = useBase();
  const { snapshot, run, now } = useWorkspace();
  const s = snapshot!;
  const initial = useInitialQuery();
  const [view, setView] = useState<View>('approved');
  const [reserveFor, setReserveFor] = useState<Handoff | null>(null);
  const [cancelFor, setCancelFor] = useState<Handoff | null>(null);
  const runRec = latestRun(s);
  const proposals = runRec?.proposals.filter((p) => p.status === 'proposed') ?? [];

  useEffect(() => {
    const v = initial?.get('view') as View | null;
    if (v && VIEWS.some((x) => x.v === v)) setView(v);
  }, [initial]);

  const counts = useMemo(() => {
    const c: Record<View, number> = { proposed: proposals.length, approved: 0, reserved: 0, handed_off: 0, completed: 0, closed: 0 };
    for (const h of s.handoffs) {
      if (h.status === 'cancelled' || h.status === 'expired') c.closed++;
      else c[h.status as Exclude<HandoffStatus, 'cancelled' | 'expired'>]++;
    }
    return c;
  }, [s.handoffs, proposals.length]);

  const list = s.handoffs
    .filter((h) => (view === 'closed' ? h.status === 'cancelled' || h.status === 'expired' : h.status === view))
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const eq = (id: string) => s.equipment.find((e) => e.id === id);
  const rq = (id: string) => s.requests.find((r) => r.id === id);

  return (
    <>
      <PageHeader
        title="Handoffs"
        description="Each assignment moves through five states. An item is held from the moment a coordinator approves it, so it can never be promised to two people. Reservations expire automatically if the pickup window passes."
      />
      <div role="tablist" aria-label="Handoff state" className="mb-4 flex flex-wrap gap-1.5">
        {VIEWS.map(({ v, label }) => (
          <button
            key={v}
            role="tab"
            type="button"
            id={`tab-${v}`}
            aria-selected={view === v}
            aria-controls="handoff-panel"
            onClick={() => setView(v)}
            className={cn('rounded border px-3 py-1.5 text-[13px] font-medium', view === v ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-surface text-ink-2 hover:text-ink')}
          >
            {label} <span className="tabular text-ink-3">({counts[v]})</span>
          </button>
        ))}
      </div>

      <div id="handoff-panel" role="tabpanel" aria-labelledby={`tab-${view}`}>
        {view === 'proposed' ? (
          <Card>
            {proposals.length === 0 ? (
              <EmptyState title="No proposals awaiting approval" action={<Link href={base + "/matching"} className="text-sm font-medium text-accent hover:underline">Go to Matching</Link>}>
                Run matching to generate proposals, then approve them from the Matching workspace where each one is explained.
              </EmptyState>
            ) : (
              <ul className="divide-y divide-line">
                {proposals.map((p) => {
                  const e = eq(p.equipmentId);
                  const r = rq(p.requestId);
                  return (
                    <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                      <HandoffBadge s="proposed" />
                      <span>
                        <span className="font-mono text-[13px] text-ink-2">{p.equipmentId}</span> {e?.type} → <span className="font-mono text-[13px] text-ink-2">{p.requestId}</span> {r?.pseudonym}
                      </span>
                      {r && <UrgencyBadge u={r.urgency} />}
                      <span className="text-xs text-ink-3">{fmtMiles(p.miles)} · {runRec?.id}</span>
                      <span className="ml-auto flex gap-2">
                        <Button size="sm" variant="primary" icon={<Check className="h-3.5 w-3.5" aria-hidden />} onClick={() => run({ type: 'proposal.approve', proposalId: p.id })}>
                          Approve
                        </Button>
                        <Link href={base + "/matching"} className="inline-flex h-8 items-center rounded border border-line px-2.5 text-[13px] font-medium hover:bg-sunken">
                          Explain
                        </Link>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        ) : list.length === 0 ? (
          <Card>
            <EmptyState title={`No handoffs in “${HANDOFF_STATUS_LABEL[view === 'closed' ? 'cancelled' : view]}”`}>
              {view === 'approved' ? 'Approve a proposal in the Matching workspace to start a handoff.' : 'Handoffs appear here as they move through the workflow.'}
            </EmptyState>
          </Card>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {list.map((h) => {
              const e = eq(h.equipmentId);
              const r = rq(h.requestId);
              const msLeft = h.reservedUntil ? new Date(h.reservedUntil).getTime() - now.getTime() : 0;
              return (
                <Card key={h.id} as="article" aria-labelledby={`h-${h.id}`} className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 id={`h-${h.id}`} className="text-[15px] font-bold">
                        {h.id}
                        {h.manualOverride && <Badge tone="warn" className="ml-2 align-middle">Manual override</Badge>}
                      </h2>
                      <p className="text-sm text-ink">
                        <span className="font-mono text-[13px] text-ink-2">{h.equipmentId}</span> {e?.type}
                        {e?.seatWidth ? ` ${e.seatWidth}"` : ''} → <span className="font-mono text-[13px] text-ink-2">{h.requestId}</span> {r?.pseudonym}
                      </p>
                      <p className="text-xs text-ink-3">
                        {e?.region} to {r?.region} · {fmtMiles(h.miles)}
                      </p>
                    </div>
                    <HandoffBadge s={h.status} />
                  </div>
                  {h.status === 'reserved' && h.reservedUntil && (
                    <p className={cn('mt-2 inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium', msLeft < 2 * 86400000 ? 'bg-warn-soft text-warn' : 'bg-sunken text-ink-2')}>
                      <CalendarClock className="h-3.5 w-3.5" aria-hidden />
                      Held until {fmtDateTime(h.reservedUntil)}
                      {h.pickupNote ? ` · ${h.pickupNote}` : ''}
                    </p>
                  )}
                  <details className="mt-3">
                    <summary className="cursor-pointer text-[13px] font-medium text-ink-2 hover:text-ink">Audit trail ({h.history.length} steps)</summary>
                    <ol className="mt-2 space-y-1.5 border-l border-line pl-3">
                      {h.history.map((x, i) => (
                        <li key={i} className="text-[13px]">
                          <span className="font-medium">{HANDOFF_STATUS_LABEL[x.status]}</span> <span className="text-ink-3">· {fmtDateTime(x.at)} · {x.actor}</span>
                          {x.note && <span className="block text-xs text-ink-2">{x.note}</span>}
                        </li>
                      ))}
                    </ol>
                  </details>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {h.status === 'approved' && (
                      <Button size="sm" variant="primary" icon={<CalendarClock className="h-3.5 w-3.5" aria-hidden />} onClick={() => setReserveFor(h)}>
                        Reserve pickup
                      </Button>
                    )}
                    {h.status === 'reserved' && (
                      <Button size="sm" variant="primary" icon={<PackageCheck className="h-3.5 w-3.5" aria-hidden />} onClick={() => run({ type: 'handoff.handOff', id: h.id })}>
                        Confirm handed off
                      </Button>
                    )}
                    {h.status === 'handed_off' && (
                      <Button size="sm" variant="primary" icon={<Check className="h-3.5 w-3.5" aria-hidden />} onClick={() => run({ type: 'handoff.complete', id: h.id })}>
                        Mark completed
                      </Button>
                    )}
                    {(h.status === 'approved' || h.status === 'reserved') && (
                      <Button size="sm" variant="danger" icon={<X className="h-3.5 w-3.5" aria-hidden />} onClick={() => setCancelFor(h)}>
                        Cancel
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
      <ReserveDialog h={reserveFor} onClose={() => setReserveFor(null)} />
      <ConfirmDialog
        open={!!cancelFor}
        onOpenChange={(v) => !v && setCancelFor(null)}
        title={`Cancel ${cancelFor?.id}?`}
        description="The item and the request are released and will be considered in the next matching run."
        confirmLabel="Cancel handoff"
        tone="danger"
        requireReason
        onConfirm={async (reason) => !!(cancelFor && (await run({ type: 'handoff.cancel', id: cancelFor.id, reason })))}
      />
    </>
  );
}

function ReserveDialog({ h, onClose }: { h: Handoff | null; onClose: () => void }) {
  const { run } = useWorkspace();
  const [days, setDays] = useState('3');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  useEffect(() => {
    setDays('3');
    setNote('');
    setErr(undefined);
  }, [h]);
  return (
    <Dialog
      open={!!h}
      onOpenChange={(v) => !v && onClose()}
      title={`Reserve pickup for ${h?.id}`}
      description="The item stays held for this window. If it is not handed off in time, the reservation expires and both the item and the request return to matching."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={busy}
            onClick={async () => {
              const d = Number(days);
              if (!Number.isInteger(d) || d < 1 || d > 30) {
                setErr('Choose 1 to 30 days.');
                return;
              }
              setBusy(true);
              const ok = await run({ type: 'handoff.reserve', id: h!.id, days: d, pickupNote: note });
              setBusy(false);
              if (ok) onClose();
            }}
          >
            Reserve
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <Field label="Hold for (days)" htmlFor="res-days" error={err}>
          <Input id="res-days" type="number" min={1} max={30} value={days} onChange={(e) => setDays(e.target.value)} aria-invalid={!!err} />
        </Field>
        <Field label="Pickup note" htmlFor="res-note" optional hint="Logistics only, e.g. “Thursday 2 pm at the warehouse”.">
          <Textarea id="res-note" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Dialog>
  );
}
