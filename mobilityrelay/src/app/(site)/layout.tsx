import type { ReactNode } from 'react';
import { SiteFooter, SiteHeader } from '@/components/site/site-chrome';

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
