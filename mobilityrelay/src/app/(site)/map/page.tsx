import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FindEquipment } from '@/components/platform/find';
import { Skeleton } from '@/components/ui/primitives';

export const metadata: Metadata = { title: 'Map', description: 'Map of available mobility equipment, with approximate locations.' };

export default function MapPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">Equipment map</h1>
      <p className="mt-2 max-w-2xl text-ink-2">Approximate locations of available equipment. Pick a town and radius to narrow it down. Exact pickup details are shared by the organization only after a match is approved.</p>
      <div className="mt-6">
        <Suspense fallback={<Skeleton className="h-96" />}>
          <FindEquipment initialView="map" />
        </Suspense>
      </div>
    </div>
  );
}
