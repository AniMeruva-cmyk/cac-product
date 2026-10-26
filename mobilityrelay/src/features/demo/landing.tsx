'use client';

import Link from 'next/link';
import { Building2, HandHeart, Map as MapIcon, RotateCcw, Search, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, PageHeader } from '@/components/ui/primitives';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useWorkspace } from '@/lib/data/workspace';
import { clearMine } from './mine';

const ROLES = [
  { href: '/demo/showcase', icon: Sparkles, title: 'Judge showcase', body: 'Six short demonstrations: optimizer vs first-come, geography, constraints, impact of one decision, benchmarks, and the full workflow.' },
  { href: '/demo/donor', icon: HandHeart, title: 'Be a donor', body: 'Donate a fictional wheelchair and follow it through inspection, matching and handoff.' },
  { href: '/demo/recipient', icon: Search, title: 'Be a requester', body: 'Request a walker with real-world constraints (doorway width, travel limit) and watch it get matched.' },
  { href: '/demo/dashboard', icon: Building2, title: 'Be a coordinator', body: 'Inspect donations, verify requests, run the optimizer, read explanations, approve, reserve and hand off.' },
  { href: '/demo/map', icon: MapIcon, title: 'See the map', body: 'Fictional equipment and requests on a real map, with proposed and approved matches drawn as routes.' },
];

export default function DemoLanding() {
  const { resetDemo, snapshot } = useWorkspace();
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <PageHeader
        title="Interactive demo"
        description="A fictional organization, Charlotte Mobility Exchange, with synthetic donations and requests. Everything you do here is saved only in this browser and is completely separate from the live service: no account, no real people, no network writes."
        actions={<Button onClick={() => setConfirm(true)}><RotateCcw className="h-4 w-4" aria-hidden /> Reset demo</Button>}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ROLES.map((r) => (
          <Link key={r.href} href={r.href} className="group rounded-md border border-line bg-surface p-5 hover:border-accent focus-visible:border-accent">
            <r.icon className="h-6 w-6 text-accent" aria-hidden />
            <h2 className="mt-3 font-bold text-ink group-hover:underline">{r.title}</h2>
            <p className="mt-1 text-sm text-ink-2">{r.body}</p>
          </Link>
        ))}
      </div>
      {snapshot && (
        <Card className="mt-6 p-4 text-sm text-ink-2">
          Demo data now: {snapshot.equipment.length} items, {snapshot.requests.length} requests, {snapshot.handoffs.filter((h) => ['approved', 'reserved', 'handed_off'].includes(h.status)).length} active handoffs, {snapshot.matchRuns.length} optimizer runs.
        </Card>
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Reset the demo?"
        description="Restores the original synthetic dataset in this browser. The live service is not affected."
        confirmLabel="Reset"
        onConfirm={async () => {
          clearMine();
          await resetDemo();
          return true;
        }}
      />
    </>
  );
}
