'use client';

import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Button, Field, Textarea } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { fmtDateTime } from '@/components/status';
import { messages } from '@/lib/platform/api';
import { rpc } from '@/lib/supabase/client';
import { useAsync } from '@/lib/use-async';

/** Private thread between the requester and the organization's coordinators. */
export function Thread({ sb, orgId, requestId, as = 'recipient' }: { sb: SupabaseClient; orgId: string; requestId: string; as?: 'recipient' | 'coordinator' }) {
  const toast = useToast();
  const { data, reload } = useAsync(() => messages(sb, orgId, requestId), [sb, orgId, requestId]);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-3 rounded border border-line p-3">
      <p className="mb-2 text-xs text-ink-3">Private between you and {as === 'recipient' ? 'the organization' : 'the requester'}. Do not share medical details; contact details are never shown automatically.</p>
      <ol className="max-h-60 space-y-2 overflow-y-auto" aria-label="Messages">
        {(data ?? []).map((m) => (
          <li key={m.id} className={m.sender_role === as ? 'ml-8 rounded bg-accent-soft p-2 text-sm' : 'mr-8 rounded bg-sunken p-2 text-sm'}>
            <span className="block text-xs text-ink-3">{m.sender_role === as ? 'You' : m.sender_role === 'coordinator' ? 'Organization' : 'Requester'} · {fmtDateTime(m.created_at)}</span>
            {m.body}
          </li>
        ))}
        {data && !data.length && <li className="text-sm text-ink-2">No messages yet.</li>}
      </ol>
      <form
        className="mt-2 space-y-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!body.trim()) return;
          setBusy(true);
          try {
            await rpc(sb, 'mr_send_message', { p_org: orgId, p_request: requestId, p_body: body });
            setBody('');
            reload();
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not send');
          }
          setBusy(false);
        }}
      >
        <Field label="Message" htmlFor={`msg-${requestId}`}>
          <Textarea id={`msg-${requestId}`} value={body} maxLength={1000} onChange={(e) => setBody(e.target.value)} />
        </Field>
        <Button size="sm" variant="primary" type="submit" loading={busy}>Send</Button>
      </form>
    </div>
  );
}
