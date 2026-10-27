'use client';

import { useEffect, useState } from 'react';
import { getClient } from '@/lib/supabase/client';
import { safeNext } from '@/lib/safe-next';
import { useT } from '@/lib/i18n';
import type { MessageKey } from '@/lib/i18n/dict';

/** Landing page for email-confirmation and sign-in links. Supabase reads the token from the URL and starts the session. */
export default function AuthCallback() {
  const t = useT();
  const [msg, setMsg] = useState<MessageKey>('cb.confirming');
  useEffect(() => {
    (async () => {
      const sb = await getClient();
      if (!sb) return setMsg('cb.notConfigured');
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      if (code) await sb.auth.exchangeCodeForSession(code).catch(() => null);
      const { data } = await sb.auth.getSession();
      if (data.session) window.location.replace(safeNext(params.get('next')));
      else setMsg('cb.confirmed');
    })();
  }, []);
  return (
    <div className="mx-auto max-w-md px-4 py-20 text-center text-lg" role="status">
      <p>{t(msg)}</p>
      <a href="/login" className="link mt-4 inline-block">{t('cb.signin')}</a>
    </div>
  );
}
