'use client';

import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Button, Field, Textarea } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { messages } from '@/lib/platform/api';
import { rpc } from '@/lib/supabase/client';
import { useAsync } from '@/lib/use-async';
import { useDates, useT } from '@/lib/i18n';

/** Private thread between the requester and the organization's coordinators. */
export function Thread({ sb, orgId, requestId, as = 'recipient' }: { sb: SupabaseClient; orgId: string; requestId: string; as?: 'recipient' | 'coordinator' }) {
  const t = useT();
  const { dateTime: fmtDateTime } = useDates();
  const toast = useToast();
  const { data, reload } = useAsync(() => messages(sb, orgId, requestId), [sb, orgId, requestId]);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-4 border-t border-line pt-4">
      <p className="mb-3 text-base text-ink-2">{as === 'recipient' ? t('thread.note.recipient') : t('thread.note.coordinator')}</p>
      <ol className="max-h-80 space-y-2 overflow-y-auto" aria-label={t('thread.list')}>
        {(data ?? []).map((m) => (
          <li key={m.id} className={m.sender_role === as ? 'ml-8 rounded bg-accent-soft px-3 py-2 text-base' : 'mr-8 rounded bg-sunken px-3 py-2 text-base'}>
            <span className="block text-sm font-bold text-ink-2">{m.sender_role === as ? t('thread.you') : m.sender_role === 'coordinator' ? t('thread.org') : t('thread.requester')} · {fmtDateTime(m.created_at)}</span>
            {m.body}
          </li>
        ))}
        {data && !data.length && <li className="text-base text-ink-2">{t('thread.empty')}</li>}
      </ol>
      <form
        className="mt-3 space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!body.trim()) return;
          setBusy(true);
          try {
            await rpc(sb, 'mr_send_message', { p_org: orgId, p_request: requestId, p_body: body });
            setBody('');
            reload();
          } catch {
            toast.error(t('thread.error'));
          }
          setBusy(false);
        }}
      >
        <Field label={t('thread.label')} htmlFor={`msg-${requestId}`}>
          <Textarea id={`msg-${requestId}`} value={body} maxLength={1000} onChange={(e) => setBody(e.target.value)} />
        </Field>
        <Button variant="primary" type="submit" loading={busy}>{t('thread.send')}</Button>
      </form>
    </div>
  );
}
