'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useDraft } from '@/lib/use-draft';
import { ErrorSummary } from '@/components/error-summary';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthGate, Breadcrumbs } from '@/components/auth-gate';
import { Button, Card, Checkbox, Field, Input, PageHeader, Select, Skeleton, Textarea } from '@/components/ui/primitives';
import { MeasureGuide } from '@/components/measure-guide';
import { Stepper, numOrNull } from '@/components/stepper';
import { useToast } from '@/components/ui/toast';
import { publicOrganizations } from '@/lib/platform/api';
import { rpc } from '@/lib/supabase/client';
import { useAsync } from '@/lib/use-async';
import { pseudonym as pseudonymSchema } from '@/lib/domain/schemas';
import { REGION_NAMES } from '@/lib/engine/geo';
import { EQUIPMENT_TYPES, isSeated, type EquipmentType } from '@/lib/engine/types';

const STEPS = ['Organization', 'What you need', 'Size and fit', 'Pickup or delivery', 'Check and send'];

export default function NewRequestPage() {
  return (
    <>
      <Breadcrumbs items={[{ href: '/account', label: 'Account' }, { href: '/account/requests', label: 'My requests' }, { label: 'New request' }]} />
      <PageHeader title="Request equipment" description="Tell a participating organization what you need. Share only practical details: never diagnoses or medical history. A caseworker, therapist or the organization can help with measurements." />
      <AuthGate title="Requesting equipment">{({ sb }) => <Wizard sb={sb} />}</AuthGate>
    </>
  );
}

function Wizard({ sb }: { sb: SupabaseClient }) {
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
    const t = new URLSearchParams(window.location.search).get('type');
    if (t && (EQUIPMENT_TYPES as readonly string[]).includes(t)) setD((x) => ({ ...x, types: [t as EquipmentType] }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD((x) => ({ ...x, [k]: v }));
  const seated = d.types.some(isSeated);
  const walking = d.types.some((t) => t === 'Walker' || t === 'Rollator');

  const validate = (s: number) => {
    const e: Record<string, string> = {};
    if (s === 0 && !d.org) e.org = 'Choose an organization';
    if (s === 1) {
      const p = pseudonymSchema.safeParse(d.pseudonym);
      if (!p.success) e.pseudonym = p.error.issues[0]!.message;
      if (!d.types.length) e.types = 'Choose at least one type';
    }
    if (s === 2) {
      const w = Number(d.weight);
      if (!(w >= 40 && w <= 700)) e.weight = 'Enter the weight the equipment must support (40–700 lb)';
      if (seated && !(Number(d.seatWidth) >= 12 && Number(d.seatWidth) <= 30)) e.seatWidth = 'Seat width (12–30 in) is needed for wheelchairs';
    }
    if (s === 3) {
      if (/(diagnos|surgery|cancer|stroke|dementia|diabetes|hiv|ssn|social security)/i.test(d.notes)) e.notes = 'Please leave out medical details. Keep notes practical.';
      if (d.maxTravel && !(Number(d.maxTravel) >= 1 && Number(d.maxTravel) <= 200)) e.maxTravel = '1–200 miles';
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
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not submit');
    } finally {
      setBusy(false);
    }
  };

  if (orgs.loading) return <Skeleton className="h-64" />;
  if (orgs.error) return <p role="alert" className="text-danger">{orgs.error}</p>;
  if (!open.length)
    return (
      <Card className="p-5">
        <p className="font-bold">No verified organization is accepting requests yet.</p>
        <p className="mt-1 text-sm text-ink-2">Requests go to verified organizations only, so a real coordinator can confirm fit with you. See <Link href="/organizations" className="font-medium text-accent hover:underline">participating organizations</Link>.</p>
      </Card>
    );

  if (done)
    return (
      <Card className="p-6">
        <div role="status">
          <h2 className="text-2xl font-bold text-ink">Your request has been sent</h2>
          <p className="mt-2 text-lg text-ink-2">Reference: <b className="text-ink">{done}</b></p>
        </div>
        <h3 className="mt-5 text-lg font-bold text-ink">What happens next</h3>
        <ol className="mt-2 list-decimal space-y-2 pl-6 text-lg text-ink">
          <li>The organization reviews your request. This usually takes a few days.</li>
          <li>When suitable equipment is available, a coordinator sets it aside for you.</li>
          <li>You get a message with pickup or delivery details. Nothing is sent to anyone else.</li>
        </ol>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button variant="primary" size="lg" onClick={() => router.push('/account/requests')}>See my requests</Button>
          <Button size="lg" onClick={() => router.push('/')}>Back to the home page</Button>
        </div>
      </Card>
    );

  return (
    <Card className="p-5">
      {draft.restored && step > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md bg-info-soft p-3 text-base text-info" role="status">
          <span>We kept the answers you started earlier on this device.</span>
          <Button size="sm" onClick={() => { draft.clear(); setErrors({}); }}>Start over</Button>
        </div>
      )}
      <ErrorSummary errors={errors} labels={{ org: 'org-first', pseudonym: 'rq-p', types: 'rq-types', weight: 'rq-w', seatWidth: 'rq-sw', notes: 'rq-n', maxTravel: 'rq-mt' }} />
      <Stepper steps={STEPS} current={step} />
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (step < STEPS.length - 1) { if (validate(step)) setStep(step + 1); } else submit(); }}>
        {step === 0 && (
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Which organization serves your area?</legend>
            <div className="space-y-2">
              {open.map((o) => (
                <label key={o.id} className="flex cursor-pointer items-start gap-3 rounded border border-line p-3 hover:bg-sunken has-[:checked]:border-accent">
                  <input id={o.id === open[0]?.id ? 'org-first' : undefined} type="radio" name="org" checked={d.org === o.id} onChange={() => set('org', o.id)} className="mt-1" />
                  <span><span className="block font-medium">{o.name}</span><span className="block text-xs text-ink-2">Serves: {o.service_regions.join(', ') || 'see organization page'} · {o.available_items} items available now</span></span>
                </label>
              ))}
            </div>
            {errors.org && <p className="mt-1 text-xs font-medium text-danger" role="alert">{errors.org}</p>}
          </fieldset>
        )}
        {step === 1 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Initials or a nickname" htmlFor="rq-p" error={errors.pseudonym} hint="Not your full name. The organization verifies your request privately.">
              <Input id="rq-p" value={d.pseudonym} maxLength={12} onChange={(e) => set('pseudonym', e.target.value)} />
            </Field>
            <Field label="How soon?" htmlFor="rq-u" hint="Urgent: for example, leaving the hospital this week.">
              <Select id="rq-u" value={d.urgency} onChange={(e) => set('urgency', e.target.value)}>
                <option value="1">Routine</option><option value="2">Soon</option><option value="3">Urgent</option>
              </Select>
            </Field>
            <fieldset id="rq-types" tabIndex={-1} className="sm:col-span-2">
              <legend className="mb-1.5 text-sm font-medium">Equipment you could use</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {EQUIPMENT_TYPES.map((t) => <Checkbox key={t} label={t} checked={d.types.includes(t)} onChange={(v) => set('types', v ? [...d.types, t] : d.types.filter((x) => x !== t))} />)}
              </div>
              {errors.types && <p className="mt-1 text-xs font-medium text-danger" role="alert">{errors.types}</p>}
            </fieldset>
          </div>
        )}
        {step === 2 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">{seated ? <MeasureGuide kind="seat" /> : <MeasureGuide kind="walker" />}</div>
            <Field label="Weight it must support (lb)" htmlFor="rq-w" error={errors.weight}>
              <Input id="rq-w" type="number" inputMode="numeric" value={d.weight} onChange={(e) => set('weight', e.target.value)} />
            </Field>
            {seated && (
              <>
                <Field label="Seat width needed (in)" htmlFor="rq-sw" error={errors.seatWidth} hint="Matched within 1 inch.">
                  <Input id="rq-sw" type="number" inputMode="numeric" value={d.seatWidth} onChange={(e) => set('seatWidth', e.target.value)} />
                </Field>
                <Field label="Seat depth needed (in)" htmlFor="rq-sd" optional hint="Matched within 2 inches.">
                  <Input id="rq-sd" type="number" inputMode="numeric" value={d.seatDepth} onChange={(e) => set('seatDepth', e.target.value)} />
                </Field>
              </>
            )}
            {walking && (
              <Field label="Handle height needed (in)" htmlFor="rq-h" optional hint="Wrist height when standing, roughly.">
                <Input id="rq-h" type="number" inputMode="numeric" value={d.handle} onChange={(e) => set('handle', e.target.value)} />
              </Field>
            )}
            <Field label="Narrowest doorway at home (in)" htmlFor="rq-door" optional hint="Equipment wider than this will not be offered.">
              <Input id="rq-door" type="number" inputMode="numeric" value={d.doorway} onChange={(e) => set('doorway', e.target.value)} />
            </Field>
            <div className="flex items-end"><Checkbox label="Must fold (for car transport)" checked={d.foldable} onChange={(v) => set('foldable', v)} /></div>
            <Field label="Preferred condition" htmlFor="rq-pc" optional hint="A preference, not a requirement.">
              <Select id="rq-pc" value={d.prefCondition} onChange={(e) => set('prefCondition', e.target.value)}>
                <option value="">No preference</option><option>Like new</option><option>Good</option><option>Fair</option>
              </Select>
            </Field>
          </div>
        )}
        {step === 3 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Your general area (town)" htmlFor="rq-r" hint="We never ask for your street address here.">
              <Select id="rq-r" value={d.region} onChange={(e) => set('region', e.target.value)}>{REGION_NAMES.map((r) => <option key={r}>{r}</option>)}</Select>
            </Field>
            <Field label="Needed by" htmlFor="rq-nb" optional>
              <Input id="rq-nb" type="date" value={d.neededBy} onChange={(e) => set('neededBy', e.target.value)} />
            </Field>
            <div className="sm:col-span-2"><Checkbox label="I can’t travel to pick it up and need delivery" checked={d.delivery} onChange={(v) => set('delivery', v)} /></div>
            {!d.delivery && (
              <Field label="Farthest you can travel (miles)" htmlFor="rq-mt" optional error={errors.maxTravel}>
                <Input id="rq-mt" type="number" inputMode="numeric" value={d.maxTravel} onChange={(e) => set('maxTravel', e.target.value)} />
              </Field>
            )}
            <Field label="Notes" htmlFor="rq-n" optional className="sm:col-span-2" error={errors.notes} hint="Practical details only, like stairs or pickup times.">
              <Textarea id="rq-n" value={d.notes} maxLength={300} onChange={(e) => set('notes', e.target.value)} />
            </Field>
          </div>
        )}
        {step === 4 && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-lg">
            <dt className="text-ink-2">Organization</dt><dd>{open.find((o) => o.id === d.org)?.name}</dd>
            <dt className="text-ink-2">Equipment</dt><dd>{d.types.join(', ')}</dd>
            <dt className="text-ink-2">Supports</dt><dd>{d.weight} lb</dd>
            {seated && <><dt className="text-ink-2">Seat</dt><dd>{d.seatWidth} in wide{d.seatDepth ? `, ${d.seatDepth} in deep` : ''}</dd></>}
            <dt className="text-ink-2">Getting it</dt><dd>{d.delivery ? 'Needs delivery' : d.maxTravel ? `Can travel up to ${d.maxTravel} mi` : 'Can travel'} · {d.region}</dd>
            <dt className="text-ink-2">Shared as</dt><dd>{d.pseudonym}</dd>
          </dl>
        )}
        {step === 4 && (
          <div className="flex flex-wrap gap-2">
            {STEPS.slice(0, 4).map((n, i) => (
              <Button key={n} size="sm" onClick={() => setStep(i)}>Change {n.toLowerCase()}</Button>
            ))}
          </div>
        )}
        <div className="flex justify-between border-t border-line pt-4">
          <Button disabled={step === 0} onClick={() => setStep(step - 1)}>{step > 0 ? `Back to ${STEPS[step - 1]!.toLowerCase()}` : 'Back'}</Button>
          <Button variant="primary" size="lg" type="submit" loading={busy}>{step < STEPS.length - 1 ? `Continue to ${STEPS[step + 1]!.toLowerCase()}` : 'Send my request'}</Button>
        </div>
      </form>
    </Card>
  );
}
