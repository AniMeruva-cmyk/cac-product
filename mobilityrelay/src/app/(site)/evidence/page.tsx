import type { Metadata } from 'next';
import EvidenceLab from '@/features/evidence-lab';

export const metadata: Metadata = { title: 'Evidence lab' };

export default function EvidencePage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <EvidenceLab />
    </div>
  );
}
