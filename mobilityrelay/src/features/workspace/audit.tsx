'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Button, Card, EmptyState, Input, PageHeader, Select } from '@/components/ui/primitives';
import { downloadText, exportTables, toCsv } from '@/lib/export';
import { fmtDateTime } from '@/components/status';
import { Pager, usePage } from '@/components/pager';
import { useWorkspace } from '@/lib/data/workspace';

const ENTITIES = [
  ['equipment', 'Equipment'],
  ['request', 'Requests'],
  ['match_run', 'Matching runs'],
  ['proposal', 'Proposals'],
  ['handoff', 'Handoffs'],
  ['system', 'System'],
] as const;

export default function AuditPage() {
  const { snapshot } = useWorkspace();
  const [entity, setEntity] = useState('all');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const rows = useMemo(() => {
    const n = q.trim().toLowerCase();
    return snapshot!.audit
      .filter((a) => (entity === 'all' || a.entity === entity) && (!n || [a.summary, a.entityId, a.actor, a.action].some((x) => x.toLowerCase().includes(n))))
      .slice()
      .reverse();
  }, [snapshot, entity, q]);
  const pg = usePage(rows, page, 25);
  return (
    <>
      <PageHeader
        title="Audit trail"
        description="Every change is recorded with a timestamp and the person or process that made it. The trail is append-only; nothing here can be edited."
        actions={
          <div className="flex flex-wrap gap-2">
            {(['equipment', 'requests', 'handoffs', 'audit'] as const).map((k) => (
              <Button key={k} onClick={() => downloadText(`mobilityrelay-${snapshot!.org.name.replace(/\W+/g, '-').toLowerCase()}-${k}-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(exportTables(snapshot!)[k]))}>
                Export {k} (CSV)
              </Button>
            ))}
          </div>
        }
      />
      <Card>
        <div className="flex flex-wrap items-end gap-3 border-b border-line p-4">
          <div className="relative min-w-[220px] flex-1">
            <label htmlFor="au-q" className="sr-only">Search audit trail</label>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden />
            <Input id="au-q" className="pl-9" placeholder="Search IDs, actions, people…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
          </div>
          <div className="flex w-[180px] flex-col gap-1">
            <label htmlFor="au-e" className="text-xs font-medium text-ink-2">Record type</label>
            <Select id="au-e" className="h-9" value={entity} onChange={(e) => { setEntity(e.target.value); setPage(1); }}>
              <option value="all">All</option>
              {ENTITIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
          </div>
        </div>
        {rows.length === 0 ? (
          <EmptyState title="No events match" />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <caption className="sr-only">Audit events, newest first</caption>
                <thead>
                  <tr className="border-b border-line text-left text-sm text-ink-2">
                    <th scope="col" className="px-4 py-2 font-medium">When</th>
                    <th scope="col" className="px-4 py-2 font-medium">Who</th>
                    <th scope="col" className="px-4 py-2 font-medium">Record</th>
                    <th scope="col" className="px-4 py-2 font-medium">Action</th>
                    <th scope="col" className="px-4 py-2 font-medium">Summary</th>
                  </tr>
                </thead>
                <tbody>
                  {pg.slice.map((a) => (
                    <tr key={a.id} className="border-b border-line last:border-0">
                      <td className="whitespace-nowrap px-4 py-2 text-ink-2"><time dateTime={a.at}>{fmtDateTime(a.at)}</time></td>
                      <td className="px-4 py-2 text-ink-2">{a.actor}</td>
                      <td className="px-4 py-2 font-mono text-sm">{a.entityId}</td>
                      <td className="px-4 py-2 font-mono text-xs text-ink-2">{a.action}</td>
                      <td className="px-4 py-2">{a.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager {...pg} total={rows.length} onPage={setPage} />
          </>
        )}
      </Card>
    </>
  );
}
