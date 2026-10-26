import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FindEquipment } from '@/components/platform/find';
import { Skeleton } from '@/components/ui/primitives';

export const metadata: Metadata = { title: 'Find equipment', description: 'Search inspected, available mobility equipment held by verified organizations.' };

export default function FindPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">Find equipment</h1>
      <p className="mt-2 max-w-2xl text-ink-2">Every item here has been inspected and approved by a verified organization. Request a type and the organization matches you with a compatible item; it confirms fit with you before handoff.</p>
      <div className="mt-6">
        <Suspense fallback={<Skeleton className="h-96" />}>
          <FindEquipment />
        </Suspense>
      </div>
    </div>
  );
}
