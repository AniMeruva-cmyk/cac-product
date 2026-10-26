import type { ReactNode } from 'react';
import { AppShell } from '@/components/app-shell';

export default function Layout({ children }: { children: ReactNode }) {
  return <AppShell mode="demo">{children}</AppShell>;
}
