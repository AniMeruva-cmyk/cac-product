'use client';

import { EQUIPMENT_TYPES } from '@/lib/engine/types';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthGate, Breadcrumbs } from '@/components/auth-gate';
import { Badge, Button, Card, CardHeader, Checkbox, EmptyState, Field, Input, PageHeader, Select, Skeleton, Textarea } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { fmtDate } from '@/components/status';
import { myMemberships } from '@/lib/platform/api';
import { isMfaRequired, StepUp } from '@/components/account/mfa';
import { rpc } from '@/lib/supabase/client';
import { useAsync } from '@/lib/use-async';
import { DEFAULT_DEADLINE_REWARD, DEFAULT_PREFERENCE_PENALTY, LEGACY_WEIGHTS } from '@/lib/engine/types';

const KEY = 'mobilityrelay:active-org';

export default function OrgSettingsPage() {
  return (
    <>
      <Breadcrumbs items={[{ href: '/account', label: 'Account' }, { label: 'Organization' }]} />
      <PageHeader title="Organization settings" description="Profile, verification, matching priorities and staff. Only organization administrators can change these." />
      <AuthGate title="Organization settings">{({ sb }) => <Settings sb={sb} />}</AuthGate>
    </>
  );
}

interface OrgRow {
  id: string; name: string; description: string; public_address: string; website: string; service_regions: string[];
  verification_status: string; accepts_donations: boolean; accepts_requests: boolean; reservation_days: number;
  weights: Record<string, number> | null;
  accepted_equipment?: string[] | null;
}

function Settings({ sb }: { sb: SupabaseClient }) {
  const mem = useAsync(() => myMemberships(sb), [sb]);
  const [orgId, setOrgId] = useState<string | null>(null);
  useEffect(() => {
    if (!mem.data?.length) return;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(KEY);
    } catch {
      /* ignore */
    }
    setOrgId(mem.data.find((m) => m.org_id === saved)?.org_id ?? mem.data[0]!.org_id);
  }, [mem.data]);
  if (mem.loading && !mem.data) return <Skeleton className="h-64" />;
  if (mem.error) return <p role="alert" className="text-danger">{mem.error}</p>;
  if (!mem.data!.length)
    return <Card><EmptyState title="You are not part of an organization" action={<Link href="/org/register" className="font-medium text-accent hover:underline">Register an organization</Link>}>If your organization already uses MobilityRelay, ask its administrator to add your email address.</EmptyState></Card>;
  const m = mem.data!.find((x) => x.org_id === orgId);
  return (
    <div className="space-y-5">
      {mem.data!.length > 1 && (
        <Field label="Organization" htmlFor="org-pick">
          <Select id="org-pick" value={orgId ?? ''} onChange={(e) => { setOrgId(e.target.value); try { localStorage.setItem(KEY, e.target.value); } catch { /* ignore */ } }}>
            {mem.data!.map((x) => <option key={x.org_id} value={x.org_id}>{x.name}</option>)}
          </Select>
        </Field>
      )}
      {m && (
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/org/dashboard" onClick={() => { try { localStorage.setItem(KEY, m.org_id); } catch { /* ignore */ } }} className="inline-flex h-10 items-center rounded bg-accent px-4 text-sm font-medium text-accent-ink hover:bg-accent/90">Open coordinator workspace</Link>
          <span className="text-sm text-ink-2">Your role: {m.role}</span>
        </div>
      )}
      {orgId && m?.role === 'admin' && <OrgEditor key={orgId} sb={sb} orgId={orgId} />}
      {orgId && m && m.role !== 'admin' && <p className="text-sm text-ink-2">Only administrators of {m.name} can change its settings.</p>}
    </div>
  );
}

function OrgEditor({ sb, orgId }: { sb: SupabaseClient; orgId: string }) {
  const toast = useToast();
  const org = useAsync(async () => {
    const { data, error } = await sb.from('organizations').select('*').eq('id', orgId).single();
    if (error) throw new Error(error.message);
    return data as OrgRow;
  }, [sb, orgId]);
  const [f, setF] = useState<OrgRow | null>(null);
  useEffect(() => { if (org.data) setF(org.data); }, [org.data]);
  const [busy, setBusy] = useState(false);
  const [evidence, setEvidence] = useState('');
  if (!f) return <Skeleton className="h-64" />;
  const w = { ...LEGACY_WEIGHTS, preference: DEFAULT_PREFERENCE_PENALTY, deadline: DEFAULT_DEADLINE_REWARD, ...(f.weights ?? {}) } as Record<string, number>;
  const setW = (k: string, v: number) => setF({ ...f, weights: { ...w, [k]: v } });
  const save = async () => {
    setBusy(true);
    try {
      const weights = f.weights ? { urgency: w.urgency, waiting: w.waiting, mile: w.mile, seatInch: w.seatInch, preference: w.preference, deadline: w.deadline } : undefined;
      await rpc(sb, 'mr_update_org_settings', {
        p_org: orgId,
        p: { description: f.description, publicAddress: f.public_address, website: f.website, acceptsDonations: f.accepts_donations, acceptsRequests: f.accepts_requests, reservationDays: f.reservation_days, ...(weights ? { weights } : {}) },
      });
      // Older databases (before migration 0009) have no accepted_equipment column; skip silently there.
      if (f.accepted_equipment) await rpc(sb, 'mr_set_accepted_equipment', { p_org: orgId, p_types: f.accepted_equipment });
      toast.success('Settings saved.');
      org.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save');
    }
    setBusy(false);
  };
  const vs = f.verification_status;
  return (
    <>
      <Card aria-labelledby="ver-h">
        <CardHeader id="ver-h" title="Verification" actions={<Badge tone={vs === 'verified' ? 'accent' : vs === 'rejected' ? 'danger' : 'warn'}>{vs === 'verified' ? 'Verified' : vs === 'pending' ? 'Under review' : vs === 'rejected' ? 'Not approved' : 'Not verified'}</Badge>} />
        <div className="space-y-3 px-4 py-4 text-sm">
          {vs === 'verified' ? (
            <p>Your organization is verified. Approved, available equipment appears in public search with an approximate location.</p>
          ) : vs === 'pending' ? (
            <p>A MobilityRelay administrator is reviewing your application. You will get a notification when it is decided.</p>
          ) : (
            <>
              <p>Until verified, your organization is hidden from the public, donors cannot choose it, and requesters cannot apply to it. Tell the reviewer how to confirm you are a real equipment program (website, nonprofit registration, a contact at a partner agency).</p>
              <Field label="Evidence for the reviewer" htmlFor="ev">
                <Textarea id="ev" value={evidence} maxLength={1000} onChange={(e) => setEvidence(e.target.value)} />
              </Field>
              <Button
                variant="primary"
                disabled={evidence.trim().length < 20}
                onClick={async () => {
                  try {
                    await rpc(sb, 'mr_request_verification', { p_org: orgId, p_evidence: evidence });
                    toast.success('Application sent.');
                    org.reload();
                  } catch (e) {
                    toast.error(e instanceof Error ? e.message : 'Could not apply');
                  }
                }}
              >
                Apply for verification
              </Button>
            </>
          )}
        </div>
      </Card>

      <Card aria-labelledby="prof-h">
        <CardHeader id="prof-h" title="Public profile" />
        <div className="grid gap-4 px-4 py-4 sm:grid-cols-2">
          <Field label="Description" htmlFor="s-d" className="sm:col-span-2"><Textarea id="s-d" value={f.description} maxLength={600} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
          <Field label="Public pickup address" htmlFor="s-a" hint="Business address only."><Input id="s-a" value={f.public_address} maxLength={200} onChange={(e) => setF({ ...f, public_address: e.target.value })} /></Field>
          <Field label="Website" htmlFor="s-w"><Input id="s-w" type="url" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} /></Field>
          <Checkbox label="Accepting donations" checked={f.accepts_donations} onChange={(v) => setF({ ...f, accepts_donations: v })} />
          <Checkbox label="Accepting requests" checked={f.accepts_requests} onChange={(v) => setF({ ...f, accepts_requests: v })} />
          {f.accepted_equipment && (
            <fieldset className="sm:col-span-2">
              <legend className="text-base font-bold">Equipment you accept</legend>
              <p className="mb-2 text-sm text-ink-2">The database refuses donations and requests for other types.</p>
              <div className="grid gap-x-4 sm:grid-cols-2">
                {EQUIPMENT_TYPES.map((t) => (
                  <Checkbox key={t} label={t} checked={f.accepted_equipment!.includes(t)} onChange={(v) => setF({ ...f, accepted_equipment: v ? [...f.accepted_equipment!, t] : f.accepted_equipment!.filter((x) => x !== t) })} />
                ))}
              </div>
            </fieldset>
          )}
          <Field label="Hold reservations for (days)" htmlFor="s-r"><Input id="s-r" type="number" min={1} max={30} value={f.reservation_days} onChange={(e) => setF({ ...f, reservation_days: Number(e.target.value) })} /></Field>
        </div>
      </Card>

      <Card aria-labelledby="w-h">
        <CardHeader id="w-h" title="Matching priorities" description="How the optimizer trades off urgency, waiting time, travel and fit. Compatibility rules are never weighed away: an incompatible pair can’t be matched at any weight." />
        <div className="px-4 py-4">
          <Checkbox label="Use custom priorities (otherwise the original MobilityRelay weights)" checked={!!f.weights} onChange={(v) => setF({ ...f, weights: v ? { urgency: w.urgency!, waiting: w.waiting!, mile: w.mile!, seatInch: w.seatInch!, preference: w.preference!, deadline: w.deadline! } : null })} />
          {f.weights && (
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {[
                ['urgency', 'Urgency (per level)', 1000],
                ['waiting', 'Waiting (per day)', 50],
                ['mile', 'Travel (per mile)', 50],
                ['seatInch', 'Seat mismatch (per inch)', 100],
                ['preference', 'Unmet preference', 200],
                ['deadline', 'Deadline (per day closer)', 200],
              ].map(([k, label, max]) => (
                <Field key={k as string} label={label as string} htmlFor={`w-${k}`}>
                  <Input id={`w-${k}`} type="number" min={0} max={max as number} value={w[k as string]} onChange={(e) => setW(k as string, Number(e.target.value))} />
                </Field>
              ))}
            </div>
          )}
        </div>
      </Card>
      <Button variant="primary" onClick={save} loading={busy}>Save settings</Button>
      <Members sb={sb} orgId={orgId} />
    </>
  );
}

function Members({ sb, orgId }: { sb: SupabaseClient; orgId: string }) {
  const toast = useToast();
  const [verified, setVerified] = useState(0);
  const list = useAsync(() => rpc<{ user_id: string; email: string; role: string; added_at: string }[]>(sb, 'mr_org_members', { p_org: orgId }), [sb, orgId]);
  const invites = useAsync(
    () => rpc<{ id: number; email: string; role: string; expires_at: string }[]>(sb, 'mr_org_invitations', { p_org: orgId }).catch(() => null),
    [sb, orgId, verified],
  );
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('coordinator');
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
      list.reload();
      invites.reload();
      return true;
    } catch (e) {
      toast.error(isMfaRequired(e) ? 'Confirm it is you with your authenticator code first (above).' : e instanceof Error ? e.message : 'Could not save');
      return false;
    }
  };
  return (
    <Card aria-labelledby="mem-h">
      <CardHeader id="mem-h" title="Staff" description="Coordinators inspect equipment, verify requests and run matching. Administrators also manage settings and staff. Changing staff needs two-step verification." />
      <div className="px-4 pt-4"><StepUp sb={sb} onVerified={() => setVerified((n) => n + 1)} /></div>
      <ul className="divide-y divide-line">
        {(list.data ?? []).map((m) => (
          <li key={m.user_id} className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-base">
            <span className="font-medium">{m.email}</span><Badge tone="outline">{m.role}</Badge><span className="text-ink-2">since {fmtDate(m.added_at)}</span>
            <Button size="sm" variant="ghost" className="ml-auto" onClick={() => act(() => rpc(sb, 'mr_remove_member', { p_org: orgId, p_user: m.user_id }), 'Removed from staff.')}>Remove</Button>
          </li>
        ))}
      </ul>
      {!!invites.data?.length && (
        <div className="border-t border-line px-4 py-3">
          <h3 className="text-base font-bold">Invitations waiting for an answer</h3>
          <ul className="mt-1 divide-y divide-line">
            {invites.data.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-2 py-2 text-base">
                <span>{i.email}</span><Badge tone="outline">{i.role}</Badge><span className="text-ink-2">expires {fmtDate(i.expires_at)}</span>
                <Button size="sm" variant="ghost" className="ml-auto" onClick={() => act(() => rpc(sb, 'mr_revoke_invitation', { p_org: orgId, p_id: i.id }), 'Invitation withdrawn.')}>Withdraw</Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <form
        className="flex flex-wrap items-end gap-3 border-t border-line px-4 py-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await act(
            () => rpc(sb, 'mr_add_member_by_email', { p_org: orgId, p_email: email.trim(), p_role: role }),
            'Done. Someone new receives an invitation to accept from their account (they need a MobilityRelay account with this email). An existing member’s role is changed straight away.',
          );
          if (ok) setEmail('');
        }}
      >
        <Field label="Email" htmlFor="m-e"><Input id="m-e" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Role" htmlFor="m-r"><Select id="m-r" value={role} onChange={(e) => setRole(e.target.value)}><option value="coordinator">Coordinator</option><option value="admin">Administrator</option></Select></Field>
        <Button type="submit">Invite or change role</Button>
      </form>
    </Card>
  );
}
