import type { Metadata } from 'next';
import { HelpBody } from '@/components/site/help';

export const metadata: Metadata = { title: 'Get help', description: 'Plain-language answers about finding, requesting and donating mobility equipment.' };

export default function HelpPage() {
  return <HelpBody />;
}
export const dynamic = 'force-static';
