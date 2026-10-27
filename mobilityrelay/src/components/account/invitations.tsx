'use client';

import type { SupabaseClient } from '@supabase/supabase-js';
import { Button } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { useDates, useT, useTf } from '@/lib/i18n';
import { rpc } from '@/lib/supabase/client';
import { useAsync } from '@/lib/use-async';

interface Invitation { id: number; org_id: string; org_name: string; role: 'coordinator' | 'admin'; expires_at: string }

/** Staff invitations addressed to the signed-in account (migration 0010). Renders nothing when there are none. */
export function MyInvitations({ sb, onChange }: { sb: SupabaseClient; onChange?: () => void }) {
  const t = useT();
  const { date: fmtDate } = useDates();
  const tf = useTf();
  const toast = useToast();
  const { data, reload } = useAsync(() => rpc<Invitation[]>(sb, 'mr_my_invitations').catch(() => [] as Invitation[]), [sb]);
  if (!data?.length) return null;
  const answer = async (inv: Invitation, accept: boolean) => {
    try {
      await rpc(sb, 'mr_respond_invitation', { p_id: inv.id, p_accept: accept });
      toast.success(accept ? tf('inv.accepted', { org: inv.org_name }) : t('inv.declined'));
      reload();
      onChange?.();
    } catch {
      toast.error(t('inv.error'));
    }
  };
  return (
    <section aria-labelledby="inv-h" className="mb-10 border-l-4 border-accent pl-4">
      <h2 id="inv-h" className="text-2xl font-bold">{t('inv.title')}</h2>
      <ul className="mt-3 space-y-4">
        {data.map((inv) => (
          <li key={inv.id} className="text-lg">
            <p>{tf('inv.item', { org: inv.org_name, role: t(inv.role === 'admin' ? 'role.admin' : 'role.coordinator') })}</p>
            <p className="text-base text-ink-2">{tf('inv.expires', { date: fmtDate(inv.expires_at) })}</p>
            <div className="mt-2 flex flex-wrap gap-3">
              <Button variant="primary" onClick={() => answer(inv, true)}>{t('inv.accept')}</Button>
              <Button onClick={() => answer(inv, false)}>{t('inv.decline')}</Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
