'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { Badge, Button, Card, EmptyState, PageHeader } from '@/components/ui/primitives';
import { EquipmentForm } from '@/components/equipment-form';
import { useWorkspace } from '@/lib/data/workspace';
import { addMine, readMine } from './mine';
import { Journey, donationStages } from './journey';

export default function DemoDonor() {
  const { snapshot } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [mine, setMine] = useState<string[]>([]);
  useEffect(() => setMine(readMine().donations), []);
  const items = (snapshot?.equipment ?? []).filter((e) => mine.includes(e.id));
  return (
    <>
      <PageHeader
        title="Donor view (demo)"
        description="Role-play a donor. In the live service a donor signs in and submits to a verified organization; here your fictional donation goes straight to the demo organization’s inventory."
        actions={<Button variant="primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" aria-hidden /> Donate an item</Button>}
      />
      {!items.length ? (
        <Card>
          <EmptyState title="You haven’t donated anything in the demo yet" action={<Button variant="primary" onClick={() => setOpen(true)}>Donate a fictional item</Button>}>
            Try a manual wheelchair with an 18-inch seat in Gastonia, then follow it through inspection and matching.
          </EmptyState>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((e) => (
            <Card key={e.id} as="article" className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-bold">{e.type}</h2>
                  <p className="text-xs text-ink-3">{e.id} · {e.region} · {e.condition}</p>
                </div>
                <Badge tone="outline">Fictional</Badge>
              </div>
              <Journey stages={donationStages(snapshot!, e.id)} />
            </Card>
          ))}
        </div>
      )}
      <p className="mt-6 text-sm text-ink-2">Next: switch to the <Link href="/demo/inventory" className="font-medium text-accent hover:underline">coordinator’s inventory</Link> to inspect it, or the <Link href="/demo/recipient" className="font-medium text-accent hover:underline">requester view</Link>.</p>
      <EquipmentForm open={open} onOpenChange={setOpen} onSaved={(id) => { addMine('donations', id); setMine(readMine().donations); }} />
    </>
  );
}
