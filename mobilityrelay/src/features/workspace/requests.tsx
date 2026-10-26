'use client';

import { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Search } from 'lucide-react';
import { Card, EmptyState, Input, PageHeader, Select, Button } from '@/components/ui/primitives';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { fmtDate, RequestStatusBadge, UrgencyBadge } from '@/components/status';
import { RequestForm } from '@/components/request-form';
import { History } from '@/components/history';
import { Pager, usePage } from '@/components/pager';
import { useWorkspace } from '@/lib/data/workspace';
import { waitingDays } from '@/lib/domain/engine-adapter';
import { REQUEST_STATUS_LABEL, REQUEST_STATUSES, type RecipientRequest } from '@/lib/domain/types';
import { EQUIPMENT_TYPES, type Urgency } from '@/lib/engine/types';
import { replaceQuery, useInitialQuery } from '@/lib/use-query';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Thread } from '@/components/platform/thread';
import { getClient } from '@/lib/supabase/client';

export default function RequestsPage() {
  const { snapshot, now } = useWorkspace();
  const s = snapshot!;
  const initial = useInitialQuery();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('active');
  const [verification, setVerification] = useState('all');
  const [urgency, setUrgency] = useState('all');
  const [type, setType] = useState('all');
  const [sort, setSort] = useState('priority');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    if (!initial) return;
    setStatus(initial.get('status') ?? 'active');
    setVerification(initial.get('verification') ?? 'all');
    setUrgency(initial.get('urgency') ?? 'all');
    const id = initial.get('id');
    if (id) setSelected(id);
  }, [initial]);
  useEffect(() => {
    if (initial) replaceQuery({ status: status === 'active' ? undefined : status, verification, urgency });
    setPage(1);
  }, [status, verification, urgency, type, q, initial]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const r = s.requests
      .map((x) => ({ ...x, waiting: waitingDays(x.submittedAt, now) }))
      .filter(
        (x) =>
          (status === 'all' || x.status === status) &&
          (verification === 'all' || x.verification === verification) &&
          (urgency === 'all' || String(x.urgency) === urgency) &&
          (type === 'all' || x.acceptedTypes.includes(type as (typeof EQUIPMENT_TYPES)[number])) &&
          (!needle || [x.id, x.pseudonym, x.region, x.notes, ...x.acceptedTypes].some((v) => v.toLowerCase().includes(needle))),
      );
    r.sort((a, b) => (sort === 'priority' ? b.urgency - a.urgency || b.waiting - a.waiting : sort === 'waiting' ? b.waiting - a.waiting : a.id.localeCompare(b.id)));
    return r;
  }, [s.requests, now, q, status, verification, urgency, type, sort]);
  const pg = usePage(rows, page);
  const unverified = s.requests.filter((r) => r.status === 'active' && r.verification === 'unverified').length;

  return (
    <>
      <PageHeader
        title="Recipient requests"
        description="The waiting list. Requests store initials, logistical requirements and a town only. Active, verified requests are included in matching."
        actions={
          <Button variant="primary" icon={<Plus className="h-4 w-4" aria-hidden />} onClick={() => setAdding(true)}>
            Add request
          </Button>
        }
      />
      <Card>
        <div className="flex flex-wrap items-end gap-3 border-b border-line p-4">
          <div className="relative min-w-[200px] flex-1">
            <label htmlFor="rq-q" className="sr-only">
              Search requests
            </label>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden />
            <Input id="rq-q" placeholder="Search ID, initials, region…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
          </div>
          <Filter id="r-status" label="Status" value={status} onChange={setStatus} options={REQUEST_STATUSES.map((x) => [x, REQUEST_STATUS_LABEL[x]])} />
          <Filter id="r-ver" label="Verification" value={verification} onChange={setVerification} options={[['verified', 'Verified'], ['unverified', 'Unverified']]} />
          <Filter id="r-urg" label="Urgency" value={urgency} onChange={setUrgency} options={[['3', 'Urgent'], ['2', 'Soon'], ['1', 'Routine']]} />
          <Filter id="r-type" label="Accepts" value={type} onChange={setType} options={EQUIPMENT_TYPES.map((t) => [t, t])} />
          <Filter id="r-sort" label="Sort" value={sort} onChange={setSort} options={[['priority', 'Urgency, then waiting'], ['waiting', 'Longest waiting'], ['id', 'ID']]} noAll />
        </div>
        {unverified > 0 && verification !== 'unverified' && (
          <p className="border-b border-line bg-warn-soft px-4 py-2 text-[13px] text-warn">
            {unverified} active request{unverified === 1 ? ' is' : 's are'} not verified and will not be matched.{' '}
            <button type="button" className="font-bold underline" onClick={() => setVerification('unverified')}>
              Show them
            </button>
          </p>
        )}
        <p className="sr-only" aria-live="polite">
          {rows.length} requests match the current filters.
        </p>
        {rows.length === 0 ? (
          <EmptyState title="No requests match these filters">Clear a filter or add a request.</EmptyState>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <caption className="sr-only">Recipient requests</caption>
                <thead>
                  <tr className="border-b border-line text-left text-[13px] text-ink-2">
                    <th scope="col" className="px-4 py-2 font-medium">ID</th>
                    <th scope="col" className="px-4 py-2 font-medium">Recipient</th>
                    <th scope="col" className="px-4 py-2 font-medium">Accepts</th>
                    <th scope="col" className="px-4 py-2 font-medium">Needs</th>
                    <th scope="col" className="px-4 py-2 font-medium">Urgency</th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">Waiting</th>
                    <th scope="col" className="px-4 py-2 font-medium">Region</th>
                    <th scope="col" className="px-4 py-2 font-medium">Status</th>
                    <th scope="col" className="px-4 py-2"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {pg.slice.map((r) => (
                    <tr key={r.id} className="border-b border-line last:border-0 hover:bg-sunken/60">
                      <td className="px-4 py-2.5 font-mono text-[13px]">{r.id}</td>
                      <td className="px-4 py-2.5 font-medium">{r.pseudonym}</td>
                      <td className="max-w-[220px] px-4 py-2.5 text-ink-2">{r.acceptedTypes.join(', ')}</td>
                      <td className="px-4 py-2.5 tabular text-ink-2">
                        ≥ {r.weightRequirement} lb{r.seatWidth ? ` · ${r.seatWidth}"` : ''}
                      </td>
                      <td className="px-4 py-2.5"><UrgencyBadge u={r.urgency} /></td>
                      <td className="px-4 py-2.5 text-right tabular text-ink-2">{r.waiting} d</td>
                      <td className="px-4 py-2.5 text-ink-2">{r.region}</td>
                      <td className="px-4 py-2.5"><RequestStatusBadge s={r.status} v={r.verification} /></td>
                      <td className="px-4 py-2.5 text-right">
                        <Button size="sm" onClick={() => setSelected(r.id)} aria-label={`Open ${r.id}`}>
                          Open
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-line md:hidden">
              {pg.slice.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => setSelected(r.id)} className="w-full px-4 py-3 text-left hover:bg-sunken/60">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[13px] text-ink-2">{r.id}</span>
                      <span className="font-medium">{r.pseudonym}</span>
                      <UrgencyBadge u={r.urgency} />
                    </div>
                    <div className="mt-0.5 text-xs text-ink-3">
                      {r.acceptedTypes.join(' or ')} · ≥ {r.weightRequirement} lb{r.seatWidth ? ` · ${r.seatWidth}"` : ''} · {r.region} · waiting {r.waiting} d
                    </div>
                    <div className="mt-1.5">
                      <RequestStatusBadge s={r.status} v={r.verification} />
                    </div>
                  </button>
                </li>
              ))}
            </ul>
            <Pager {...pg} total={rows.length} onPage={setPage} />
          </>
        )}
      </Card>
      <RequestForm open={adding} onOpenChange={setAdding} onSaved={(id) => setSelected(id)} />
      <RequestDetail id={selected} onClose={() => setSelected(null)} />
    </>
  );
}

function Filter({ id, label, value, onChange, options, noAll }: { id: string; label: string; value: string; onChange: (v: string) => void; options: [string, string][]; noAll?: boolean }) {
  return (
    <div className="flex w-[150px] flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium text-ink-2">
        {label}
      </label>
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="h-9">
        {!noAll && <option value="all">All</option>}
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </Select>
    </div>
  );
}

function RequestDetail({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { snapshot, run, now, mode } = useWorkspace();
  const r: RecipientRequest | undefined = snapshot!.requests.find((x) => x.id === id);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<null | 'cancel' | 'close'>(null);
  if (!r) return null;
  const events = snapshot!.audit.filter((a) => a.entity === 'request' && a.entityId === r.id);
  const handoff = snapshot!.handoffs.filter((h) => h.requestId === r.id);
  const active = r.status === 'active';
  return (
    <>
      <Dialog
        open={!!id && !editing}
        onOpenChange={(v) => !v && onClose()}
        title={`${r.id} · ${r.pseudonym}`}
        description={`Submitted ${fmtDate(r.submittedAt)} · waiting ${waitingDays(r.submittedAt, now)} days`}
        wide
        footer={
          <>
            {active && (
              <Button variant="ghost" icon={<Pencil className="h-3.5 w-3.5" aria-hidden />} onClick={() => setEditing(true)}>
                Edit
              </Button>
            )}
            {active && r.verification === 'unverified' && (
              <Button variant="primary" onClick={() => run({ type: 'request.verify', id: r.id })}>
                Mark verified
              </Button>
            )}
            {active && (
              <>
                <Button variant="ghost" onClick={() => setConfirm('close')}>
                  Close
                </Button>
                <Button variant="danger" onClick={() => setConfirm('cancel')}>
                  Cancel request
                </Button>
              </>
            )}
            {(r.status === 'cancelled' || r.status === 'closed') && (
              <Button variant="secondary" onClick={() => run({ type: 'request.reopen', id: r.id })}>
                Reopen
              </Button>
            )}
          </>
        }
      >
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              <dt className="text-ink-2">Status</dt>
              <dd><RequestStatusBadge s={r.status} v={r.verification} /></dd>
              <dt className="text-ink-2">Accepts</dt>
              <dd>{r.acceptedTypes.join(', ')}</dd>
              <dt className="text-ink-2">Weight to support</dt>
              <dd className="tabular">{r.weightRequirement} lb</dd>
              <dt className="text-ink-2">Seat width</dt>
              <dd className="tabular">{r.seatWidth ? `${r.seatWidth}" (±1")` : 'Not applicable'}</dd>
              <dt className="text-ink-2">Region</dt>
              <dd>{r.region}</dd>
              {r.notes && (
                <>
                  <dt className="text-ink-2">Notes</dt>
                  <dd>{r.notes}</dd>
                </>
              )}
              {handoff.length > 0 && (
                <>
                  <dt className="text-ink-2">Handoffs</dt>
                  <dd>{handoff.map((h) => `${h.id} (${h.status.replace('_', ' ')})`).join(', ')}</dd>
                </>
              )}
            </dl>
            {active && (
              <div className="mt-5">
                <p className="mb-1.5 text-[13px] font-medium text-ink">Prioritize</p>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Set urgency">
                  {([1, 2, 3] as Urgency[]).map((u) => (
                    <Button key={u} size="sm" variant={r.urgency === u ? 'subtle' : 'secondary'} aria-pressed={r.urgency === u} disabled={r.urgency === u} onClick={() => run({ type: 'request.setUrgency', id: r.id, urgency: u }, { undo: { type: 'request.setUrgency', id: r.id, urgency: r.urgency } })}>
                      {u === 1 ? 'Routine' : u === 2 ? 'Soon' : 'Urgent'}
                    </Button>
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-ink-3">Urgency is a coordinator judgment about timing, not a medical rating.</p>
              </div>
            )}
          </div>
          <div>
            <h3 className="mb-2 text-sm font-bold">History</h3>
            <History events={events} />
          </div>
          {mode === 'supabase' && r.recipientLinked && <CoordinatorThread orgId={snapshot!.org.id} requestId={r.id} />}
        </div>
      </Dialog>
      <RequestForm open={editing} onOpenChange={setEditing} editing={r} />
      <ConfirmDialog
        open={confirm === 'cancel'}
        onOpenChange={(v) => !v && setConfirm(null)}
        title={`Cancel ${r.id}?`}
        description="Cancelled requests leave the waiting list. You can reopen them later."
        confirmLabel="Cancel request"
        tone="danger"
        requireReason
        onConfirm={async (reason) => !!(await run({ type: 'request.cancel', id: r.id, reason }, { undo: { type: 'request.reopen', id: r.id } }))}
      />
      <ConfirmDialog
        open={confirm === 'close'}
        onOpenChange={(v) => !v && setConfirm(null)}
        title={`Close ${r.id}?`}
        description="Use Close when a request is resolved some other way (for example, no response). You can reopen it later."
        confirmLabel="Close request"
        requireReason
        onConfirm={async (reason) => !!(await run({ type: 'request.close', id: r.id, reason }, { undo: { type: 'request.reopen', id: r.id } }))}
      />
    </>
  );
}

/** Messages with a requester who submitted through their own account (live workspace only). */
function CoordinatorThread({ orgId, requestId }: { orgId: string; requestId: string }) {
  const [sb, setSb] = useState<SupabaseClient | null>(null);
  useEffect(() => {
    getClient().then(setSb);
  }, []);
  if (!sb) return null;
  return (
    <div className="lg:col-span-2">
      <h3 className="mb-1 text-sm font-bold">Messages with the requester</h3>
      <Thread sb={sb} orgId={orgId} requestId={requestId} as="coordinator" />
    </div>
  );
}
