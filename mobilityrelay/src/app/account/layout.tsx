import type { ReactNode } from 'react';
import { SiteFooter, SiteHeader } from '@/components/site/site-chrome';
import { AccountNav } from '@/components/account/account-nav';

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[200px_minmax(0,1fr)]">
        <AccountNav />
        <main id="main" tabIndex={-1} className="min-w-0">
          {children}
        </main>
      </div>
      <SiteFooter />
    </>
  );
}
