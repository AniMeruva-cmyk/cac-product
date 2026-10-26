import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FindEquipment } from '@/components/platform/find';
import { Skeleton } from '@/components/ui/primitives';
import { PageIntro } from '@/components/site/page-intro';

export const metadata: Metadata = { title: 'Find equipment', description: 'Search inspected, available mobility equipment held by verified organizations.' };

export default function FindPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <PageIntro title="find.title" lead="find.lead.full" />
      <div className="mt-8">
        <Suspense fallback={<Skeleton className="h-96" />}>
          <FindEquipment />
        </Suspense>
      </div>
    </div>
  );
}
