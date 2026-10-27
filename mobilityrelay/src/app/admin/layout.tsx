import type { ReactNode } from 'react';
import AccountLayout from '@/app/account/layout';
import { EnglishOnlyNote } from '@/components/site/bilingual';

/** The platform verification queue shares the account layout; it is a staff page and English-only for now. */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <AccountLayout>
      <EnglishOnlyNote />
      {children}
    </AccountLayout>
  );
}
