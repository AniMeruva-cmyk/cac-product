'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useDraft } from '@/lib/use-draft';
import { ErrorSummary } from '@/components/error-summary';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthGate, Breadcrumbs } from '@/components/auth-gate';
import { Button, Checkbox, Field, Input, PageHeader, Select, Skeleton, Textarea } from '@/components/ui/primitives';
import { MeasureGuide } from '@/components/measure-guide';
import { SummaryList } from '@/components/summary-list';
import { Stepper, numOrNull } from '@/components/stepper';
import { useToast } from '@/components/ui/toast';
import { publicOrganizations } from '@/lib/platform/api';
import { rpc } from '@/lib/supabase/client';
import { useAsync } from '@/lib/use-async';
import { pseudonym as pseudonymSchema } from '@/lib/domain/schemas';
import { REGION_NAMES } from '@/lib/engine/geo';
import { EQUIPMENT_TYPES, isSeated, type EquipmentType } from '@/lib/engine/types';
import { useT, useTf } from '@/lib/i18n';
import type { MessageKey } from '@/lib/i18n/dict';

const STEPS: MessageKey[] = ['req.step.org', 'req.step.need', 'req.step.size', 'req.step.getting', 'req.step.check'];

export default function NewRequestPage() {
  const t = useT();
  return (
    <>
      <Breadcrumbs items={[{ href: '/account', label: t('crumb.account') }, { href: '/account/requests', label: t('crumb.requests') }, { label: t('crumb.newRequest') }]} />
      <PageHeader title={t('req.title')} description={t('req.lead')} />
      <AuthGate>{({ sb }) => <Wizard sb={sb} />}</AuthGate>
    </>
  );
}

function Wizard({ sb }: { sb: SupabaseClient }) {
  const t = useT();
  const tf = useTf();
  const doneRef = useRef<HTMLHeadingElement>(null);
  const toast = useToast();
  const router = useRouter();
  const orgs = useAsync(() => publicOrganizations(sb), [sb]);
  const open = useMemo(() => (orgs.data ?? []).filter((o) => o.accepts_requests), [orgs.data]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const draft = useDraft('mr-draft-request', {
    step: 0, org: '', pseudonym: '', types: ['Walker'] as EquipmentType[], urgency: '1', weight: '', seatWidth: '', seatDepth: '', doorway: '', foldable: false, handle: '',
    region: 'Charlotte', delivery: false, maxTravel: '', neededBy: '', notes: '', prefCondition: '',
  });
  const d = draft.value;
  const setD = draft.setValue;
  const step = d.step;
  const setStep = (n: number) => {
    setErrors({});
    setD((x) => ({ ...x, step: n }));
    window.scrollTo({ top: 0 });
  };
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('type');
    if (q && (EQUIPMENT_TYPES as readonly string[]).includes(q)) setD((x) => ({ ...x, types: [q as EquipmentType] }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD((x) => ({ ...x, [k]: v }));
  const seated = d.types.some(isSeated);
  const walking = d.types.some((x) => x === 'Walker' || x === 'Rollator');
  useEffect(() => {
    if (done) doneRef.current?.focus();
  }, [done]);

  const validate = (s: number) => {
    const e: Record<string, string> = {};
    if (s === 0 && !d.org) e.org = t('req.org.err');
    if (s === 1) {
      if (!pseudonymSchema.safeParse(d.pseudonym).success) e.pseudonym = t('req.pseudonym.err');
      if (!d.types.length) e.types = t('req.types.err');
    }
    if (s === 2) {
      const w = Number(d.weight);
      if (!(w >= 40 && w <= 700)) e.weight = t('req.weight.err');
      if (seated && !(Number(d.seatWidth) >= 12 && Number(d.seatWidth) <= 30)) e.seatWidth = t('req.seatWidth.err');
    }
    if (s === 3) {
      if (/(diagnos|surgery|cancer|stroke|dementia|diabetes|hiv|ssn|social security)/i.test(d.notes)) e.notes = t('form.medical');
      if (d.maxTravel && !(Number(d.maxTravel) >= 1 && Number(d.maxTravel) <= 200)) e.maxTravel = t('req.maxTravel.err');
    }
    setErrors(e);
    return !Object.keys(e).length;
  };

  const submit = async () => {
    setBusy(true);
    try {
      const id = await rpc<string>(sb, 'mr_submit_request', {
        p_org: d.org,
        p: {
          pseudonym: d.pseudonym.trim(),
          acceptedTypes: d.types,
          weightRequirement: Number(d.weight),
          seatWidth: seated ? Number(d.seatWidth) : null,
          urgency: Number(d.urgency),
          region: d.region,
          notes: d.notes.trim(),
          seatDepth: seated ? numOrNull(d.seatDepth) : null,
          maxOverallWidth: numOrNull(d.doorway),
          needsFoldable: d.foldable,
          handleHeight: walking ? numOrNull(d.handle) : null,
          needsDelivery: d.delivery,
          maxTravelMiles: d.delivery ? null : numOrNull(d.maxTravel),
          neededBy: d.neededBy || null,
          prefs: d.prefCondition ? { minCondition: d.prefCondition } : null,
        },
      });
      draft.clear();
      setDone(id);
    } catch {
      toast.error(t('form.submitError'));
    } finally {
      setBusy(false);
    }
  };

  if (orgs.loading) return <Skeleton className="h-64" />;
  if (orgs.error)
    return (
      <div role="alert" className="border-l-4 border-danger bg-danger-soft/40 px-5 py-4">
        <p className="text-lg text-ink">{t('form.loadError')}</p>
        <Button variant="primary" className="mt-3" onClick={() => orgs.reload()}>{t('state.retry')}</Button>
      </div>
    );
  if (!open.length)
    return (
      <div className="border-t-2 border-ink/70 pt-5">
        <p className="text-xl font-bold">{t('form.noOrgs.title')}</p>
        <p className="mt-2 text-lg text-ink-2">{t('form.noOrgs.body')} <Link href="/organizations" className="link">{t('form.noOrgs.link')}</Link>.</p>
      </div>
    );

  if (done)
    return (
      <div className="max-w-2xl">
        <div role="status" className="border-l-4 border-accent bg-accent-soft/50 px-5 py-5">
          <h2 ref={doneRef} tabIndex={-1} className="text-2xl font-bold text-ink">{t('req.done.title')}</h2>
          <p className="mt-2 text-lg text-ink-2">{t('req.done.ref')}: <b className="font-mono text-ink">{done}</b></p>
        </div>
        <h3 className="mt-8 text-xl font-bold text-ink">{t('req.done.next')}</h3>
        <ol className="mt-3 list-decimal space-y-2 pl-6 text-lg text-ink">
          <li>{t('req.done.1')}</li>
          <li>{t('req.done.2')}</li>
          <li>{t('req.done.3')}</li>
        </ol>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button variant="primary" size="lg" onClick={() => router.push('/account/requests')}>{t('req.done.mine')}</Button>
          <Button size="lg" onClick={() => router.push('/')}>{t('req.done.home')}</Button>
        </div>
      </div>
    );

  return (
    <div className="max-w-3xl">
      {draft.restored && step > 0 && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-l-4 border-info bg-info-soft/50 px-4 py-3 text-lg text-ink" role="status">
          <span>{t('form.restored')}</span>
          <Button onClick={() => { draft.clear(); setErrors({}); }}>{t('form.startOver')}</Button>
        </div>
      )}
      <ErrorSummary errors={errors} labels={{ org: 'org-first', pseudonym: 'rq-p', types: 'rq-types', weight: 'rq-w', seatWidth: 'rq-sw', notes: 'rq-n', maxTravel: 'rq-mt' }} />
      <Stepper steps={STEPS.map((k) => t(k))} current={step} />
      <form noValidate className="space-y-6" onSubmit={(e) => { e.preventDefault(); if (step < STEPS.length - 1) { if (validate(step)) setStep(step + 1); } else submit(); }}>
        {step === 0 && (
          <fieldset>
            <legend className="mb-3 text-lg font-bold">{t('req.org.legend')}</legend>
            <div className="space-y-2">
              {open.map((o) => (
                <label key={o.id} className="flex min-h-12 cursor-pointer items-start gap-3 rounded border-2 border-line px-4 py-3 hover:bg-sunken has-[:checked]:border-accent has-[:checked]:bg-accent-soft/40">
                  <input id={o.id === open[0]?.id ? 'org-first' : undefined} type="radio" name="org" checked={d.org === o.id} onChange={() => set('org', o.id)} className="mt-1 h-5 w-5 shrink-0 accent-[rgb(var(--accent))]" />
                  <span><span className="block text-lg font-bold">{o.name}</span><span className="block text-base text-ink-2">{tf('req.org.serves', { regions: o.service_regions.join(', ') || t('req.org.servesUnknown') })} · {tf('req.org.items', { n: o.available_items })}</span></span>
                </label>
              ))}
            </div>
            {errors.org && <p className="mt-2 text-base font-bold text-danger">{errors.org}</p>}
          </fieldset>
        )}
        {step === 1 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('req.pseudonym')} htmlFor="rq-p" error={errors.pseudonym} hint={t('req.pseudonym.hint')}>
              <Input id="rq-p" value={d.pseudonym} maxLength={12} onChange={(e) => set('pseudonym', e.target.value)} />
            </Field>
            <Field label={t('req.urgency')} htmlFor="rq-u" hint={t('req.urgency.hint')}>
              <Select id="rq-u" value={d.urgency} onChange={(e) => set('urgency', e.target.value)}>
                <option value="1">{t('urgency.1')}</option><option value="2">{t('urgency.2')}</option><option value="3">{t('urgency.3')}</option>
              </Select>
            </Field>
            <fieldset id="rq-types" tabIndex={-1} className="sm:col-span-2">
              <legend className="text-lg font-bold">{t('req.types')}</legend>
              <p className="mb-2 text-base text-ink-2">{t('req.types.hint')}</p>
              <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
                {EQUIPMENT_TYPES.map((x) => <Checkbox key={x} label={t(('eq.' + x) as MessageKey)} checked={d.types.includes(x)} onChange={(v) => set('types', v ? [...d.types, x] : d.types.filter((y) => y !== x))} />)}
              </div>
              {errors.types && <p className="mt-2 text-base font-bold text-danger">{errors.types}</p>}
            </fieldset>
          </div>
        )}
        {step === 2 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">{seated ? <MeasureGuide kind="seat" /> : <MeasureGuide kind="walker" />}</div>
            <Field label={t('req.weight')} htmlFor="rq-w" error={errors.weight} hint={t('req.weight.hint')}>
              <Input id="rq-w" type="number" inputMode="numeric" value={d.weight} onChange={(e) => set('weight', e.target.value)} />
            </Field>
            {seated && (
              <>
                <Field label={t('req.seatWidth')} htmlFor="rq-sw" error={errors.seatWidth} hint={t('req.seatWidth.hint')}>
                  <Input id="rq-sw" type="number" inputMode="numeric" value={d.seatWidth} onChange={(e) => set('seatWidth', e.target.value)} />
                </Field>
                <Field label={t('req.seatDepth')} htmlFor="rq-sd" optional hint={t('req.seatDepth.hint')}>
                  <Input id="rq-sd" type="number" inputMode="numeric" value={d.seatDepth} onChange={(e) => set('seatDepth', e.target.value)} />
                </Field>
              </>
            )}
            {walking && (
              <Field label={t('req.handle')} htmlFor="rq-h" optional hint={t('req.handle.hint')}>
                <Input id="rq-h" type="number" inputMode="numeric" value={d.handle} onChange={(e) => set('handle', e.target.value)} />
              </Field>
            )}
            <Field label={t('req.doorway')} htmlFor="rq-door" optional hint={t('req.doorway.hint')}>
              <Input id="rq-door" type="number" inputMode="numeric" value={d.doorway} onChange={(e) => set('doorway', e.target.value)} />
            </Field>
            <div className="flex items-end"><Checkbox label={t('req.fold')} checked={d.foldable} onChange={(v) => set('foldable', v)} /></div>
            <Field label={t('req.condition')} htmlFor="rq-pc" optional hint={t('req.condition.hint')}>
              <Select id="rq-pc" value={d.prefCondition} onChange={(e) => set('prefCondition', e.target.value)}>
                <option value="">{t('req.condition.none')}</option><option value="Like new">{t('cond.Like new')}</option><option value="Good">{t('cond.Good')}</option><option value="Fair">{t('cond.Fair')}</option>
              </Select>
            </Field>
          </div>
        )}
        {step === 3 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('req.region')} htmlFor="rq-r" hint={t('req.region.hint')}>
              <Select id="rq-r" value={d.region} onChange={(e) => set('region', e.target.value)}>{REGION_NAMES.map((r) => <option key={r}>{r}</option>)}</Select>
            </Field>
            <Field label={t('req.neededBy')} htmlFor="rq-nb" optional>
              <Input id="rq-nb" type="date" value={d.neededBy} onChange={(e) => set('neededBy', e.target.value)} />
            </Field>
            <div className="sm:col-span-2"><Checkbox label={t('req.delivery')} checked={d.delivery} onChange={(v) => set('delivery', v)} /></div>
            {!d.delivery && (
              <Field label={t('req.maxTravel')} htmlFor="rq-mt" optional error={errors.maxTravel}>
                <Input id="rq-mt" type="number" inputMode="numeric" value={d.maxTravel} onChange={(e) => set('maxTravel', e.target.value)} />
              </Field>
            )}
            <Field label={t('req.notes')} htmlFor="rq-n" optional className="sm:col-span-2" error={errors.notes} hint={t('req.notes.hint')}>
              <Textarea id="rq-n" value={d.notes} maxLength={300} onChange={(e) => set('notes', e.target.value)} />
            </Field>
          </div>
        )}
        {step === 4 && (
          <SummaryList
            rows={[
              [t('req.sum.org'), open.find((o) => o.id === d.org)?.name ?? ''],
              [t('req.sum.equipment'), d.types.map((x) => t(('eq.' + x) as MessageKey)).join(', ')],
              [t('req.sum.urgency'), t(('urgency.' + d.urgency) as MessageKey)],
              [t('req.sum.supports'), tf('req.sum.supports.v', { n: d.weight })],
              ...(seated ? [[t('req.sum.seat'), tf('req.sum.seat.v', { w: d.seatWidth }) + (d.seatDepth ? tf('req.sum.seat.depth', { d: d.seatDepth }) : '')] as [string, string]] : []),
              [t('req.sum.getting'), `${d.delivery ? t('req.sum.delivery') : d.maxTravel ? tf('req.sum.travel', { n: d.maxTravel }) : t('req.sum.travelAny')} · ${d.region}`],
              [t('req.sum.as'), d.pseudonym],
            ]}
          />
        )}
        {step === 4 && (
          <div className="flex flex-wrap gap-2">
            {STEPS.slice(0, 4).map((n, i) => (
              <Button key={n} onClick={() => setStep(i)}>{tf('form.change', { step: t(n) })}</Button>
            ))}
          </div>
        )}
        <div className="flex flex-col-reverse gap-3 border-t border-line pt-6 sm:flex-row sm:justify-between">
          {step > 0 ? <Button size="lg" onClick={() => setStep(step - 1)}>{tf('form.backTo', { step: t(STEPS[step - 1]!) })}</Button> : <span />}
          <Button variant="primary" size="lg" type="submit" loading={busy}>{step < STEPS.length - 1 ? tf('form.continueTo', { step: t(STEPS[step + 1]!) }) : t('req.submit')}</Button>
        </div>
      </form>
    </div>
  );
}
