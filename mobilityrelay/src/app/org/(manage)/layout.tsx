import type { ReactNode } from 'react';
import AccountLayout from '@/app/account/layout';
import { EnglishOnlyNote } from '@/components/site/bilingual';

/** Organization registration and settings share the account layout; they are staff pages and English-only for now. */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <AccountLayout>
      <EnglishOnlyNote />
      {children}
    </AccountLayout>
  );
}
