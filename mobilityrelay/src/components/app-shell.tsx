'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  FlaskConical,
  History,
  LayoutDashboard,
  Menu,
  Package,
  RotateCcw,
  Route,
  Sparkles,
  Users,
  X,
  LogOut,
  Compass,
  Presentation,
  HandHeart,
  UserRound,
  Map as MapIcon,
  Settings,
  Scale,
} from 'lucide-react';
import { Brand, ThemeToggle } from '@/components/brand';
import { Badge, Button, cn, Skeleton } from '@/components/ui/primitives';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useWorkspace, WorkspaceProvider } from '@/lib/data/workspace';
import { GuidedTour } from '@/components/guided-tour';
import { BaseContext, useBase } from '@/lib/data/base';

const DEMO_EXTRA = [
  { href: '/demo', label: 'Demo home', icon: Compass },
  { href: '/demo/showcase', label: 'Judge showcase', icon: Presentation },
  { href: '/demo/donor', label: 'Donor view', icon: HandHeart },
  { href: '/demo/recipient', label: 'Recipient view', icon: UserRound },
  { href: '/demo/map', label: 'Map', icon: MapIcon },
];

function useNav() {
  const base = useBase();
  const core = [
    { href: base + '/dashboard', label: 'Coordinator dashboard', icon: LayoutDashboard },
    { href: base + '/inventory', label: 'Inventory', icon: Package },
    { href: base + '/requests', label: 'Requests', icon: Users },
    { href: base + '/matching', label: 'Matching', icon: Sparkles },
    { href: base + '/compare', label: 'Compare methods', icon: ArrowLeftRight },
    { href: base + '/handoffs', label: 'Handoffs', icon: Route },
    { href: base + '/audit', label: 'Audit trail', icon: History },
  ];
  if (base === '/demo') return [...DEMO_EXTRA, ...core, { href: '/demo/policy', label: 'Policy and fairness', icon: Scale }, { href: '/demo/evidence', label: 'Evidence lab', icon: FlaskConical }];
  return [...core, { href: '/org/settings', label: 'Organization settings', icon: Settings }, { href: '/account', label: 'My account', icon: UserRound }];
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  const nav = useNav();
  return (
    <ul className="space-y-0.5">
      {nav.map(({ href, label, icon: Icon }) => {
        const active = href === '/demo' ? path === '/demo' : path === href || path.startsWith(href + '/');
        return (
          <li key={href}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex items-center gap-2.5 rounded px-2.5 py-2 text-sm font-medium transition-colors',
                active ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-sunken hover:text-ink',
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              {label}
            </Link>
          </li>
        );
      })}
      <li className="pt-3">
        <Link href="/methodology" onClick={onNavigate} className="flex items-center gap-2.5 rounded px-2.5 py-2 text-sm text-ink-2 hover:bg-sunken hover:text-ink">
          <BookOpen className="h-4 w-4" aria-hidden />
          Methodology
        </Link>
      </li>
    </ul>
  );
}

function ModeBanner() {
  const { mode, snapshot, user, signOut } = useWorkspace();
  const [confirm, setConfirm] = useState(false);
  const { resetDemo } = useWorkspace();
  if (mode === 'supabase')
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge tone="accent">Live organization workspace</Badge>
        <span className="text-ink-2">
          {snapshot?.org.name} · {user?.email} ({user?.role})
        </span>
        <Button size="sm" variant="ghost" icon={<LogOut className="h-3.5 w-3.5" aria-hidden />} onClick={() => signOut()}>
          Sign out
        </Button>
      </div>
    );
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <Badge tone="warn">Interactive demo · fictional data</Badge>
      <span className="text-ink-2">
        <span className="font-medium text-ink">Charlotte Mobility Exchange</span> is fictional. Everything here is synthetic, stays in this browser, and never touches real records.
      </span>
      <Button size="sm" variant="ghost" icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden />} onClick={() => setConfirm(true)}>
        Reset demo data
      </Button>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Reset demo data?"
        description="This restores the original synthetic dataset and clears your changes, match runs and handoffs in this browser. It never touches any hosted organization data."
        confirmLabel="Reset demo data"
        tone="danger"
        onConfirm={async () => {
          await resetDemo();
        }}
      />
    </div>
  );
}

function ShellInner({ children }: { children: ReactNode }) {
  const { ready, error } = useWorkspace();
  const base = useBase();
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open]);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
      <aside className="hidden border-r border-line bg-surface lg:block">
        <div className="sticky top-0 flex h-screen flex-col px-3 py-4">
          <div className="px-2 pb-5">
            <Brand href="/" />
          </div>
          <nav aria-label="Application" className="flex-1 overflow-y-auto">
            <NavList />
          </nav>
          <div className="border-t border-line px-2 pt-3">
            <ThemeToggle />
          </div>
        </div>
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-[rgb(10_20_25/0.45)]" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-surface px-3 py-4 shadow-pop">
            <div className="flex items-center justify-between px-2 pb-5">
              <Brand href="/" />
              <button type="button" className="rounded p-1.5 text-ink-2 hover:bg-sunken" onClick={() => setOpen(false)} aria-label="Close navigation">
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <nav aria-label="Application">
              <NavList onNavigate={() => setOpen(false)} />
            </nav>
            <div className="mt-auto border-t border-line px-2 pt-3">
              <ThemeToggle />
            </div>
          </div>
        </div>
      )}

      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur">
          <div className="flex items-center gap-3 px-4 py-2.5 lg:px-6">
            <button type="button" className="rounded p-1.5 text-ink-2 hover:bg-sunken lg:hidden" onClick={() => setOpen(true)} aria-label="Open navigation" aria-expanded={open}>
              <Menu className="h-5 w-5" aria-hidden />
            </button>
            <div className="lg:hidden">
              <Brand href="/" />
            </div>
            <div className="hidden min-w-0 flex-1 lg:block">
              <ModeBanner />
            </div>
            <div className="ml-auto">
              {base === '/demo' && <GuidedTour />}
            </div>
          </div>
          <div className="border-t border-line px-4 py-2 lg:hidden">
            <ModeBanner />
          </div>
        </header>
        <main id="main" className="px-4 py-6 lg:px-6 lg:py-7" tabIndex={-1}>
          {error ? (
            <WorkspaceError error={error} />
          ) : ready ? (
            children
          ) : (
            <div className="space-y-4" aria-busy="true" aria-label="Loading">
              <Skeleton className="h-8 w-64" />
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {Array.from({ length: 8 }, (_, i) => (
                  <Skeleton key={i} className="h-24" />
                ))}
              </div>
              <Skeleton className="h-72" />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function WorkspaceError({ error }: { error: string }) {
  const path = usePathname();
  if (error === 'SIGN_IN_REQUIRED')
    return (
      <div role="alert" className="max-w-xl rounded-md border border-line bg-surface p-5 text-sm">
        <p className="font-bold text-ink">Sign in to open your organization workspace.</p>
        <p className="mt-1 text-ink-2">The coordinator workspace shows real records and requires a coordinator account.</p>
        <div className="mt-3 flex flex-wrap gap-3">
          <Link href={`/login?next=${encodeURIComponent(path)}`} className="font-bold text-accent underline">Sign in</Link>
          <Link href="/demo" className="font-medium text-ink-2 underline">Explore the demo instead</Link>
        </div>
      </div>
    );
  if (error === 'NOT_CONFIGURED')
    return (
      <div role="alert" className="max-w-xl rounded-md border border-warn/40 bg-warn-soft p-5 text-sm text-warn">
        <p className="font-bold">The live service is not configured on this deployment.</p>
        <p className="mt-1">No database connection is set up yet, so real organization workspaces are unavailable. <Link href="/demo" className="font-bold underline">The interactive demo</Link> works without it.</p>
      </div>
    );
  return (
    <div role="alert" className="max-w-xl rounded-md border border-danger/40 bg-danger-soft p-4 text-sm text-danger">
      {error}{' '}
      <Link href="/account" className="font-bold underline">Go to my account</Link>
    </div>
  );
}

export function AppShell({ children, mode }: { children: ReactNode; mode: 'demo' | 'org' }) {
  return (
    <BaseContext.Provider value={mode === 'demo' ? '/demo' : '/org'}>
      <WorkspaceProvider mode={mode}>
        <ShellInner>{children}</ShellInner>
      </WorkspaceProvider>
    </BaseContext.Provider>
  );
}

