'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Button, Card, CardHeader, Field, Input } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { useT } from '@/lib/i18n';

/**
 * Two-step verification (Supabase Auth TOTP).
 *
 * The database decides what needs it (migration 0010 reads the token's "aal"
 * claim); these components only help people enrol and step up. Codes are
 * typed, never pasted into a URL, and the QR code has a written key beside it
 * for people who cannot scan.
 */

export interface Aal {
  current: 'aal1' | 'aal2' | null;
  next: 'aal1' | 'aal2' | null;
  factorId: string | null;
}

export function useAal(sb: SupabaseClient) {
  const [aal, setAal] = useState<Aal | null>(null);
  const refresh = useCallback(async () => {
    const [{ data: lvl }, { data: f }] = await Promise.all([sb.auth.mfa.getAuthenticatorAssuranceLevel(), sb.auth.mfa.listFactors()]);
    const factor = f?.totp?.find((x) => x.status === 'verified') ?? null;
    setAal({ current: (lvl?.currentLevel as Aal['current']) ?? null, next: (lvl?.nextLevel as Aal['next']) ?? null, factorId: factor?.id ?? null });
  }, [sb]);
  useEffect(() => {
    refresh();
  }, [refresh]);
  return { aal, refresh };
}

/** True when an RPC error means "verify with two-step first". */
export const isMfaRequired = (e: unknown) => e instanceof Error && /two-step verification is required|mfa_required/i.test(e.message);

const sixDigits = (v: string) => v.replace(/\D/g, '').slice(0, 6);

/** Code entry used at sign-in and before privileged actions. */
export function CodeForm({ sb, factorId, submitLabel, onDone }: { sb: SupabaseClient; factorId: string; submitLabel: string; onDone: () => void }) {
  const t = useT();
  const id = useId();
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-3"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr(null);
        const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code });
        setBusy(false);
        if (error) {
          setErr(t('mfa.badCode'));
          setCode('');
          return;
        }
        onDone();
      }}
    >
      <Field label={t('mfa.code')} htmlFor={id} error={err ?? undefined}>
        <Input id={id} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" value={code} onChange={(e) => setCode(sixDigits(e.target.value))} className="max-w-[12rem] font-mono text-xl tracking-widest" aria-invalid={!!err} />
      </Field>
      <Button type="submit" variant="primary" loading={busy} disabled={code.length !== 6}>
        {submitLabel}
      </Button>
    </form>
  );
}

/**
 * Shown above privileged controls. Renders nothing when the session is
 * already verified; otherwise offers the code step, or explains how to set
 * up two-step verification.
 */
export function StepUp({ sb, onVerified }: { sb: SupabaseClient; onVerified?: () => void }) {
  const t = useT();
  const toast = useToast();
  const { aal, refresh } = useAal(sb);
  if (!aal || aal.current === 'aal2') return null;
  return (
    <div className="border-l-4 border-warn bg-warn-soft p-4" role="region" aria-labelledby="stepup-h">
      <h3 id="stepup-h" className="text-lg font-bold">{t('stepup.title')}</h3>
      {aal.factorId ? (
        <>
          <p className="mb-3 mt-1 text-base">{t('stepup.lead')}</p>
          <CodeForm
            sb={sb}
            factorId={aal.factorId}
            submitLabel={t('stepup.submit')}
            onDone={async () => {
              await refresh();
              toast.success(t('stepup.done'));
              onVerified?.();
            }}
          />
        </>
      ) : (
        <p className="mt-1 text-base">
          {t('stepup.needSetup')}{' '}
          <Link className="link" href="/account/settings#mfa-h">{t('stepup.setupLink')}</Link>
        </p>
      )}
    </div>
  );
}

/** Account settings card: enrol, show status, turn off. */
export function MfaCard({ sb }: { sb: SupabaseClient }) {
  const t = useT();
  const toast = useToast();
  const { aal, refresh } = useAal(sb);
  const [enrol, setEnrol] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [removing, setRemoving] = useState(false);

  const start = async () => {
    // Clear abandoned, unverified attempts first so they do not pile up.
    const { data } = await sb.auth.mfa.listFactors();
    for (const f of data?.all ?? []) if (f.status === 'unverified') await sb.auth.mfa.unenroll({ factorId: f.id });
    const { data: e, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: `MobilityRelay ${new Date().toISOString().slice(0, 10)}` });
    if (error || !e) return toast.error(t('mfa.error'));
    setEnrol({ id: e.id, qr: e.totp.qr_code, secret: e.totp.secret });
  };

  return (
    <Card aria-labelledby="mfa-h">
      <CardHeader id="mfa-h" title={t('mfa.title')} description={t('mfa.lead')} />
      <div className="space-y-4 p-4 text-base">
        {!aal ? null : aal.factorId ? (
          <>
            <p className="font-bold text-accent" role="status">{t('mfa.on')}</p>
            {removing ? (
              aal.current === 'aal2' ? null : (
                <>
                  <p>{t('mfa.removeNeedsCode')}</p>
                  <CodeForm sb={sb} factorId={aal.factorId} submitLabel={t('stepup.submit')} onDone={refresh} />
                </>
              )
            ) : null}
            {(!removing || aal.current === 'aal2') && (
              <Button
                variant="ghost"
                onClick={async () => {
                  if (aal.current !== 'aal2') return setRemoving(true);
                  const { error } = await sb.auth.mfa.unenroll({ factorId: aal.factorId! });
                  if (error) return toast.error(t('mfa.error'));
                  setRemoving(false);
                  await refresh();
                  toast.success(t('mfa.removed'));
                }}
              >
                {t('mfa.remove')}
              </Button>
            )}
            <p className="text-ink-2">{t('mfa.lost')}</p>
          </>
        ) : !enrol ? (
          <>
            <p>{t('mfa.off')}</p>
            <Button onClick={start}>{t('mfa.setup')}</Button>
          </>
        ) : (
          <>
            <p>{t('mfa.scan')}</p>
            {/* eslint-disable-next-line @next/next/no-img-element -- data: SVG from the Auth server; no network request */}
            <img src={enrol.qr} alt={t('mfa.qrAlt')} className="h-48 w-48 border border-line bg-white p-2" />
            <div>
              <p>{t('mfa.manual')}</p>
              <p className="mt-1 select-all break-all font-mono text-lg tracking-wider">{enrol.secret.replace(/(.{4})/g, '$1 ').trim()}</p>
            </div>
            <CodeForm
              sb={sb}
              factorId={enrol.id}
              submitLabel={t('mfa.verify')}
              onDone={async () => {
                setEnrol(null);
                await refresh();
                toast.success(t('mfa.on'));
              }}
            />
            <Button variant="ghost" onClick={async () => { await sb.auth.mfa.unenroll({ factorId: enrol.id }); setEnrol(null); }}>
              {t('mfa.cancel')}
            </Button>
          </>
        )}
      </div>
    </Card>
  );
}
