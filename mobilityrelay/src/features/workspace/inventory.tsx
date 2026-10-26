'use client';

import { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Search } from 'lucide-react';
import { Card, EmptyState, Input, PageHeader, Select, Button } from '@/components/ui/primitives';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { AvailabilityBadge, EquipmentStatusBadge, fmtDate, InspectionBadge } from '@/components/status';
import { EquipmentForm } from '@/components/equipment-form';
import { InspectionPanel } from '@/components/inspection-panel';
import { History } from '@/components/history';
import { Pager, usePage } from '@/components/pager';
import { useWorkspace } from '@/lib/data/workspace';
import { AVAILABILITY_LABEL, AVAILABILITY_STATUSES, INSPECTION_LABEL, INSPECTION_STATUSES, type Equipment } from '@/lib/domain/types';
import { REGION_NAMES } from '@/lib/engine/geo';
import { EQUIPMENT_TYPES } from '@/lib/engine/types';
import { replaceQuery, useInitialQuery } from '@/lib/use-query';

type SortKey = 'id' | 'received' | 'type';

export default function InventoryPage() {
  const { snapshot } = useWorkspace();
  const s = snapshot!;
  const initial = useInitialQuery();
  const [q, setQ] = useState('');
  const [type, setType] = useState('all');
  const [inspection, setInspection] = useState('all');
  const [availability, setAvailability] = useState('all');
  const [region, setRegion] = useState('all');
  const [sort, setSort] = useState<SortKey>('id');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    if (!initial) return;
    setInspection(initial.get('inspection') ?? 'all');
    setAvailability(initial.get('availability') ?? 'all');
    setType(initial.get('type') ?? 'all');
    setQ(initial.get('q') ?? '');
    const id = initial.get('id');
    if (id) setSelected(id);
  }, [initial]);
  useEffect(() => {
    if (initial) replaceQuery({ inspection, availability, type, q: q || undefined });
    setPage(1);
  }, [inspection, availability, type, q, region, initial]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const r = s.equipment.filter(
      (e) =>
        (type === 'all' || e.type === type) &&
        (inspection === 'all' || e.inspection === inspection) &&
        (availability === 'all' || e.availability === availability) &&
        (region === 'all' || e.region === region) &&
        (!needle || [e.id, e.type, e.description, e.region, e.notes].some((x) => x.toLowerCase().includes(needle))),
    );
    r.sort((a, b) => (sort === 'received' ? b.receivedAt.localeCompare(a.receivedAt) : sort === 'type' ? a.type.localeCompare(b.type) || a.id.localeCompare(b.id) : a.id.localeCompare(b.id)));
    return r;
  }, [s.equipment, q, type, inspection, availability, region, sort]);
  const pg = usePage(rows, page);
  const pendingCount = s.equipment.filter((e) => e.inspection === 'pending' && e.availability !== 'withdrawn').length;

  return (
    <>
      <PageHeader
        title="Equipment inventory"
        description="Every donated item, its inspection status and availability. Only items that are inspected, approved and available can enter matching."
        actions={
          <Button variant="primary" icon={<Plus className="h-4 w-4" aria-hidden />} onClick={() => setAdding(true)}>
            Add equipment
          </Button>
        }
      />
      <Card>
        <div className="flex flex-wrap items-end gap-3 border-b border-line p-4">
          <div className="relative min-w-[200px] flex-1">
            <label htmlFor="inv-q" className="sr-only">
              Search equipment
            </label>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden />
            <Input id="inv-q" placeholder="Search ID, type, description, region…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
          </div>
          <Filter id="f-insp" label="Inspection" value={inspection} onChange={setInspection} options={INSPECTION_STATUSES.map((t) => [t, INSPECTION_LABEL[t]])} />
          <details className="w-full" open={type !== 'all' || availability !== 'all' || region !== 'all' || sort !== 'id' ? true : undefined}>
            <summary className="inline-flex min-h-11 cursor-pointer items-center text-base font-bold text-accent">More filters and sorting</summary>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <Filter id="f-type" label="Type" value={type} onChange={setType} options={EQUIPMENT_TYPES.map((t) => [t, t])} />
              <Filter id="f-avail" label="Availability" value={availability} onChange={setAvailability} options={AVAILABILITY_STATUSES.map((t) => [t, AVAILABILITY_LABEL[t]])} />
              <Filter id="f-region" label="Region" value={region} onChange={setRegion} options={REGION_NAMES.map((t) => [t, t])} />
              <Filter id="f-sort" label="Sort" value={sort} onChange={(v) => setSort(v as SortKey)} options={[['id', 'ID'], ['received', 'Newest received'], ['type', 'Type']]} noAll />
            </div>
          </details>
        </div>
        {pendingCount > 0 && inspection !== 'pending' && (
          <p className="border-b border-line bg-warn-soft px-4 py-2 text-sm text-warn">
            {pendingCount} item{pendingCount === 1 ? '' : 's'} awaiting inspection.{' '}
            <button type="button" className="font-bold underline" onClick={() => setInspection('pending')}>
              Show them
            </button>
          </p>
        )}
        <p className="sr-only" aria-live="polite">
          {rows.length} items match the current filters.
        </p>
        {rows.length === 0 ? (
          <EmptyState title="No equipment matches these filters">Clear a filter or add a donated item.</EmptyState>
        ) : (
          <>
            <div className="relative hidden overflow-x-auto md:block">
              <table className="w-full text-base">
                <caption className="sr-only">Equipment inventory</caption>
                <thead>
                  <tr className="border-b-2 border-line text-left text-sm text-ink">
                    <th scope="col" className="px-4 py-3 font-bold">Equipment</th>
                    <th scope="col" className="px-4 py-3 font-bold">Status</th>
                    <th scope="col" className="px-4 py-3 font-bold">Size and capacity</th>
                    <th scope="col" className="px-4 py-3 font-bold">Region</th>
                    <th scope="col" className="px-4 py-3 font-bold">Received</th>
                    <th scope="col" className="px-4 py-3 font-bold">ID</th>
                    <th scope="col" className="px-4 py-2"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {pg.slice.map((e) => (
                    <tr key={e.id} className="border-b border-line last:border-0 hover:bg-sunken/60">
                      <td className="max-w-[300px] px-4 py-3">
                        <div className="text-base font-bold text-ink">{e.type}</div>
                        <div className="truncate text-sm text-ink-2">{e.description}</div>
                      </td>
                      <td className="px-4 py-3"><EquipmentStatusBadge inspection={e.inspection} availability={e.availability} note /></td>
                      <td className="px-4 py-3 tabular text-ink-2">
                        {e.weightCapacity} lb{e.seatWidth ? ` · ${e.seatWidth}" seat` : ''}
                        <div className="text-sm text-ink-2">{e.condition}</div>
                      </td>
                      <td className="px-4 py-3 text-ink-2">{e.region}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-ink-2">{fmtDate(e.receivedAt)}</td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-sm text-ink-2">{e.id}</td>
                      <td className="px-4 py-3 text-right">
                        <Button size="sm" variant={e.inspection === 'pending' ? 'primary' : 'secondary'} onClick={() => setSelected(e.id)} aria-label={`${e.inspection === 'pending' ? 'Inspect' : 'Open'} ${e.id}`}>
                          {e.inspection === 'pending' ? 'Inspect' : 'Open'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-line md:hidden">
              {pg.slice.map((e) => (
                <li key={e.id}>
                  <button type="button" onClick={() => setSelected(e.id)} className="w-full px-4 py-3 text-left hover:bg-sunken/60">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-base font-bold">{e.type}</span>
                      <span className="font-mono text-sm text-ink-2">{e.id}</span>
                    </div>
                    <div className="mt-0.5 text-sm text-ink-2">
                      {e.weightCapacity} lb{e.seatWidth ? ` · ${e.seatWidth}"` : ''} · {e.region} · {e.condition}
                    </div>
                    <div className="mt-1.5">
                      <EquipmentStatusBadge inspection={e.inspection} availability={e.availability} note />
                    </div>
                  </button>
                </li>
              ))}
            </ul>
            <Pager {...pg} total={rows.length} onPage={setPage} />
          </>
        )}
      </Card>
      <EquipmentForm open={adding} onOpenChange={setAdding} onSaved={(id) => setSelected(id)} />
      <EquipmentDetail id={selected} onClose={() => setSelected(null)} />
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

function EquipmentDetail({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { snapshot, run } = useWorkspace();
  const e: Equipment | undefined = snapshot!.equipment.find((x) => x.id === id);
  const [confirm, setConfirm] = useState<null | 'reject' | 'withdraw' | 'unavailable' | 'reopen'>(null);
  const [editing, setEditing] = useState(false);
  if (!e) return null;
  const events = snapshot!.audit.filter((a) => a.entity === 'equipment' && a.entityId === e.id);
  const handoff = snapshot!.handoffs.find((h) => h.equipmentId === e.id && ['approved', 'reserved', 'handed_off'].includes(h.status));
  const inspections = snapshot!.inspections.filter((i) => i.equipmentId === e.id);
  const locked = e.availability === 'reserved' || e.availability === 'handed_off';

  return (
    <>
      <Dialog
        open={!!id && !editing}
        onOpenChange={(v) => !v && onClose()}
        title={`${e.id} · ${e.type}`}
        description={e.description}
        wide
        footer={
          <>
            {!locked && e.availability !== 'withdrawn' && (
              <Button variant="ghost" icon={<Pencil className="h-3.5 w-3.5" aria-hidden />} onClick={() => setEditing(true)}>
                Edit
              </Button>
            )}
            {e.inspection !== 'pending' && !locked && e.availability !== 'withdrawn' && (
              <Button variant="ghost" onClick={() => setConfirm('reopen')}>
                Reopen inspection
              </Button>
            )}
            {e.availability === 'available' && (
              <Button variant="ghost" onClick={() => setConfirm('unavailable')}>
                Mark unavailable
              </Button>
            )}
            {e.availability === 'unavailable' && (
              <Button variant="ghost" onClick={() => run({ type: 'equipment.setAvailability', id: e.id, availability: 'available', reason: 'Back in service' })}>
                Mark available
              </Button>
            )}
            {!locked && e.availability !== 'withdrawn' && (
              <Button variant="danger" onClick={() => setConfirm('withdraw')}>
                Withdraw
              </Button>
            )}
          </>
        }
      >
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              <dt className="text-ink-2">Status</dt>
              <dd><EquipmentStatusBadge inspection={e.inspection} availability={e.availability} note /></dd>
              <dt className="text-ink-2">Inspection</dt>
              <dd><InspectionBadge s={e.inspection} /></dd>
              <dt className="text-ink-2">Availability</dt>
              <dd><AvailabilityBadge s={e.availability} /></dd>
              <dt className="text-ink-2">Weight capacity</dt>
              <dd className="tabular">{e.weightCapacity} lb</dd>
              <dt className="text-ink-2">Seat width</dt>
              <dd className="tabular">{e.seatWidth ? `${e.seatWidth}"` : 'Not applicable'}</dd>
              <dt className="text-ink-2">Condition</dt>
              <dd>{e.condition}</dd>
              <dt className="text-ink-2">Pickup region</dt>
              <dd>{e.region}</dd>
              <dt className="text-ink-2">Coordinates</dt>
              <dd className="tabular">{e.location ? `${e.location.lat}, ${e.location.lng}` : 'Region center used'}</dd>
              <dt className="text-ink-2">Received</dt>
              <dd>{fmtDate(e.receivedAt)}</dd>
              {e.notes && (
                <>
                  <dt className="text-ink-2">Notes</dt>
                  <dd>{e.notes}</dd>
                </>
              )}
              {handoff && (
                <>
                  <dt className="text-ink-2">Handoff</dt>
                  <dd>
                    {handoff.id} for {handoff.requestId}
                  </dd>
                </>
              )}
            </dl>

            {e.inspection === 'pending' && e.availability !== 'withdrawn' && <InspectionPanel key={e.id} e={e} run={run} onRejectWithoutReason={() => setConfirm('reject')} />}
          </div>
          <div>
            <h3 className="mb-2 text-sm font-bold">Staff inspections</h3>
            {inspections.length ? (
              <ul className="mb-4 space-y-1 text-sm">
                {inspections.map((i) => (
                  <li key={i.id} className="text-ink-2">
                    <span className="font-medium text-ink">{i.outcome === 'needs_info' ? 'Needs more information' : i.outcome.charAt(0).toUpperCase() + i.outcome.slice(1)}</span> by {i.actor}, {fmtDate(i.at)}
                    {i.notes ? ` — ${i.notes}` : ''}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mb-4 text-sm text-ink-2">Not inspected yet.</p>
            )}
            <h3 className="mb-2 text-sm font-bold">Status history</h3>
            <History events={events} />
          </div>
        </div>
      </Dialog>
      <EquipmentForm open={editing} onOpenChange={setEditing} editing={e} />
      <ConfirmDialog
        open={confirm === 'reject'}
        onOpenChange={(v) => !v && setConfirm(null)}
        title={`Reject ${e.id}?`}
        description="Rejected equipment is never matched. You can reopen the inspection later."
        confirmLabel="Reject item"
        tone="danger"
        requireReason
        reasonLabel="Why was it rejected?"
        onConfirm={async (reason) => !!(await run({ type: 'equipment.inspect', id: e.id, outcome: 'rejected', notes: reason }))}
      />
      <ConfirmDialog
        open={confirm === 'withdraw'}
        onOpenChange={(v) => !v && setConfirm(null)}
        title={`Withdraw ${e.id}?`}
        description="Withdrawn equipment leaves the inventory permanently (for example, the donor took it back). This cannot be undone."
        confirmLabel="Withdraw item"
        tone="danger"
        requireReason
        onConfirm={async (reason) => !!(await run({ type: 'equipment.setAvailability', id: e.id, availability: 'withdrawn', reason }))}
      />
      <ConfirmDialog
        open={confirm === 'unavailable'}
        onOpenChange={(v) => !v && setConfirm(null)}
        title={`Mark ${e.id} unavailable?`}
        description="Unavailable items (for example, out for repair) are excluded from matching until marked available again."
        confirmLabel="Mark unavailable"
        requireReason
        onConfirm={async (reason) => !!(await run({ type: 'equipment.setAvailability', id: e.id, availability: 'unavailable', reason }, { undo: { type: 'equipment.setAvailability', id: e.id, availability: 'available', reason: 'Undo' } }))}
      />
      <ConfirmDialog
        open={confirm === 'reopen'}
        onOpenChange={(v) => !v && setConfirm(null)}
        title={`Reopen inspection for ${e.id}?`}
        description="The item returns to pending inspection and is excluded from matching until approved again."
        confirmLabel="Reopen inspection"
        requireReason
        onConfirm={async (reason) => !!(await run({ type: 'equipment.reopenInspection', id: e.id, notes: reason }))}
      />
    </>
  );
}
