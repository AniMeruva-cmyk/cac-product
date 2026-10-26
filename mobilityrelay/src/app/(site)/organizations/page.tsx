import type { Metadata } from 'next';
import Link from 'next/link';
import { OrgDirectory } from '@/components/platform/org-directory';

export const metadata: Metadata = { title: 'Organizations', description: 'Verified organizations that inspect and hand off donated mobility equipment.' };

export default function OrganizationsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">Participating organizations</h1>
      <p className="mt-2 max-w-2xl text-ink-2">Equipment closets, loan programs and nonprofits that inspect donations and match them to requests. Each is verified by a MobilityRelay administrator before it appears here. <Link href="/org/register" className="font-medium text-accent hover:underline">Run a program? Register it.</Link></p>
      <div className="mt-6"><OrgDirectory /></div>
    </div>
  );
}
