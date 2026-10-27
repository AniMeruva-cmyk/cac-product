import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FindEquipment } from '@/components/platform/find';
import { Skeleton } from '@/components/ui/primitives';
import { PageIntro } from '@/components/site/page-intro';

export const metadata: Metadata = { title: 'Map', description: 'Map of available mobility equipment, with approximate locations.' };

export default function MapPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <PageIntro title="map.title" lead="map.lead" />
      <div className="mt-8">
        <Suspense fallback={<Skeleton className="h-96" />}>
          <FindEquipment initialView="map" />
        </Suspense>
      </div>
    </div>
  );
}
