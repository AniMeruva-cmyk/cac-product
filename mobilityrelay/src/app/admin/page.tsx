'use client';

import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthGate, Breadcrumbs } from '@/components/auth-gate';
import { Button, Card, EmptyState, Field, PageHeader, Skeleton, Textarea } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { fmtDateTime } from '@/components/status';
import { rpc } from '@/lib/supabase/client';
import { useAsync } from '@/lib/use-async';

interface Pending { request_id: number; org_id: string; org_name: string; website: string; public_address: string; evidence: string; submitted_at: string }

export default function AdminPage() {
  return (
    <>
      <Breadcrumbs items={[{ href: '/account', label: 'Account' }, { label: 'Verification queue' }]} />
      <PageHeader title="Organization verification" description="Platform administrators decide which organizations appear publicly. Check the evidence independently (website, registration, a phone call) before approving." />
      <AuthGate title="The verification queue">{({ sb }) => <Queue sb={sb} />}</AuthGate>
    </>
  );
}

function Queue({ sb }: { sb: SupabaseClient }) {
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => rpc<Pending[]>(sb, 'mr_pending_verifications'), [sb]);
  const [notes, setNotes] = useState<Record<number, string>>({});
  if (loading && !data) return <Skeleton className="h-48" />;
  if (error) return <p role="alert" className="text-danger">{/platform administrators/i.test(error) ? 'Only platform administrators can see this page.' : error}</p>;
  if (!data!.length) return <Card><EmptyState title="No organizations are waiting">New applications appear here.</EmptyState></Card>;
  const decide = async (r: Pending, decision: 'approved' | 'rejected') => {
    try {
      await rpc(sb, 'mr_review_verification', { p_request: r.request_id, p_decision: decision, p_notes: notes[r.request_id] ?? '' });
      toast.success(decision === 'approved' ? `${r.org_name} verified.` : `${r.org_name} not approved.`);
      reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save decision');
    }
  };
  return (
    <div className="space-y-3">
      {data!.map((r) => (
        <Card key={r.request_id} as="article" className="p-4">
          <h2 className="font-bold">{r.org_name}</h2>
          <p className="text-xs text-ink-3">Applied {fmtDateTime(r.submitted_at)}</p>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-ink-2">Website</dt><dd>{r.website ? <a href={r.website} target="_blank" rel="noreferrer noopener" className="text-accent underline">{r.website}</a> : '—'}</dd>
            <dt className="text-ink-2">Address</dt><dd>{r.public_address || '—'}</dd>
            <dt className="text-ink-2">Evidence</dt><dd className="whitespace-pre-wrap">{r.evidence}</dd>
          </dl>
          <Field label="Notes to the organization" htmlFor={`n-${r.request_id}`} optional className="mt-3">
            <Textarea id={`n-${r.request_id}`} value={notes[r.request_id] ?? ''} onChange={(e) => setNotes({ ...notes, [r.request_id]: e.target.value })} />
          </Field>
          <div className="mt-3 flex gap-2">
            <Button variant="primary" onClick={() => decide(r, 'approved')}>Verify</Button>
            <Button variant="danger" onClick={() => decide(r, 'rejected')}>Decline</Button>
          </div>
        </Card>
      ))}
    </div>
  );
}
