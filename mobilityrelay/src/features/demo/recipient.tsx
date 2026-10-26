'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { Badge, Button, Card, EmptyState, PageHeader } from '@/components/ui/primitives';
import { RequestForm } from '@/components/request-form';
import { useWorkspace } from '@/lib/data/workspace';
import { addMine, readMine } from './mine';
import { Journey, requestStages } from './journey';

export default function DemoRecipient() {
  const { snapshot } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [mine, setMine] = useState<string[]>([]);
  useEffect(() => setMine(readMine().requests), []);
  const reqs = (snapshot?.requests ?? []).filter((r) => mine.includes(r.id));
  return (
    <>
      <PageHeader
        title="Requester view (demo)"
        description="Role-play someone who needs equipment, or a caseworker helping them. Only initials and practical requirements are collected; never medical details."
        actions={<Button variant="primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" aria-hidden /> New request</Button>}
      />
      {!reqs.length ? (
        <Card>
          <EmptyState title="No demo requests yet" action={<Button variant="primary" onClick={() => setOpen(true)}>Request fictional equipment</Button>}>
            Try an urgent walker request in Concord, with a 28-inch doorway limit in the optional details.
          </EmptyState>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {reqs.map((r) => {
            const h = [...snapshot!.handoffs].reverse().find((x) => x.requestId === r.id && !['cancelled', 'expired'].includes(x.status));
            const item = h ? snapshot!.equipment.find((e) => e.id === h.equipmentId) : null;
            return (
              <Card key={r.id} as="article" className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-bold">{r.acceptedTypes.join(' or ')}</h2>
                    <p className="text-xs text-ink-3">{r.id} · {r.pseudonym} · {r.region}</p>
                  </div>
                  <Badge tone="outline">Fictional</Badge>
                </div>
                {item && <p className="mt-2 rounded bg-sunken p-2 text-sm">Set aside: <b>{item.type}</b> ({item.id}, {item.region}, about {h!.miles.toFixed(0)} mi){h!.pickupNote ? ` · ${h!.pickupNote}` : ''}</p>}
                <Journey stages={requestStages(snapshot!, r.id)} />
              </Card>
            );
          })}
        </div>
      )}
      <p className="mt-6 text-sm text-ink-2">Next: as the coordinator, <Link href="/demo/requests" className="font-medium text-accent hover:underline">verify the request</Link>, then <Link href="/demo/matching" className="font-medium text-accent hover:underline">run matching</Link>.</p>
      <RequestForm open={open} onOpenChange={setOpen} onSaved={(id) => { addMine('requests', id); setMine(readMine().requests); }} />
    </>
  );
}
