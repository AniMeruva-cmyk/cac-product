import type { Metadata } from 'next';
import { DonateIntro } from '@/components/site/donate-intro';

export const metadata: Metadata = { title: 'Donate equipment', description: 'Give a wheelchair, walker, rollator or other mobility aid a second life through a verified local organization.' };

export default function DonatePage() {
  return <DonateIntro />;
}
