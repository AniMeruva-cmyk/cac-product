'use client';

import { useEffect, useState } from 'react';
import { getClient } from '@/lib/supabase/client';
import { safeNext } from '@/lib/safe-next';

/** Landing page for email-confirmation links. Supabase reads the token from the URL and starts the session. */
export default function AuthCallback() {
  const [msg, setMsg] = useState('Confirming your email…');
  useEffect(() => {
    (async () => {
      const sb = await getClient();
      if (!sb) return setMsg('The live service is not configured.');
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      if (code) await sb.auth.exchangeCodeForSession(code).catch(() => null);
      const { data } = await sb.auth.getSession();
      if (data.session) window.location.replace(safeNext(params.get('next')));
      else setMsg('Your email is confirmed. Please sign in.');
    })();
  }, []);
  return (
    <div className="mx-auto max-w-md px-4 py-20 text-center" role="status">
      <p>{msg}</p>
      <a href="/login" className="mt-4 inline-block text-accent underline">Go to sign in</a>
    </div>
  );
}
