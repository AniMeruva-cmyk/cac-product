import type { Metadata } from 'next';
import { OrgDirectory } from '@/components/platform/org-directory';
import { PageIntro } from '@/components/site/page-intro';
import { T } from '@/lib/i18n';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Organizations', description: 'Verified organizations that inspect and hand off donated mobility equipment.' };

export default function OrganizationsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <PageIntro title="orgs.title" lead="orgs.lead" />
      <p className="mt-3 text-lg">
        <Link href="/org/register" className="link"><T k="orgs.register" /></Link>
      </p>
      <div className="mt-8"><OrgDirectory /></div>
    </div>
  );
}
