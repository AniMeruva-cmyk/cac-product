'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useDraft } from '@/lib/use-draft';
import { ErrorSummary } from '@/components/error-summary';
import { stripMetadata } from '@/lib/strip-metadata';
import { ImagePlus, Sparkles, Trash2 } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthGate, Breadcrumbs } from '@/components/auth-gate';
import { Button, Checkbox, Field, Input, PageHeader, Select, Skeleton, Textarea } from '@/components/ui/primitives';
import { SummaryList } from '@/components/summary-list';
import { useT, useTf } from '@/lib/i18n';
import type { MessageKey } from '@/lib/i18n/dict';
import { MeasureGuide } from '@/components/measure-guide';
import { Stepper, numOrNull, triBool } from '@/components/stepper';
import { useToast } from '@/components/ui/toast';
import { publicOrganizations } from '@/lib/platform/api';
import { rpc } from '@/lib/supabase/client';
import { useAsync } from '@/lib/use-async';
import { REGION_NAMES } from '@/lib/engine/geo';
import { EQUIPMENT_TYPES, isSeated, type EquipmentType } from '@/lib/engine/types';
import { CONDITIONS } from '@/lib/domain/types';

const STEPS: MessageKey[] = ['don.step.org', 'don.step.item', 'don.step.measure', 'don.step.pickup', 'don.step.photos', 'don.step.check'];
const MAX_PHOTOS = 6;
const MAX_BYTES = 5 * 1024 * 1024;
const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export default function NewDonationPage() {
  const t = useT();
  return (
    <>
      <Breadcrumbs items={[{ href: '/account', label: t('crumb.account') }, { href: '/account/donations', label: t('crumb.donations') }, { label: t('crumb.newDonation') }]} />
      <PageHeader title={t('don.title')} description={t('don.lead')} />
      <AuthGate>{({ sb, session }) => <DonationWizard sb={sb} uid={session.user.id} />}</AuthGate>
    </>
  );
}

interface Draft {
  org: string;
  type: EquipmentType;
  brand: string;
  model: string;
  condition: string;
  description: string;
  weightCapacity: string;
  seatWidth: string;
  seatDepth: string;
  overallWidth: string;
  foldable: string;
  handleMin: string;
  handleMax: string;
  wheels: string;
  region: string;
  pickupAddress: string;
  canDeliver: boolean;
  availableFrom: string;
  notes: string;
}

function DonationWizard({ sb, uid }: { sb: SupabaseClient; uid: string }) {
  const t = useT();
  const tf = useTf();
  const toast = useToast();
  const [done, setDone] = useState<{ id: string; uploaded: number; failed: boolean } | null>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (done) doneRef.current?.focus();
  }, [done]);
  const router = useRouter();
  const orgs = useAsync(() => publicOrganizations(sb), [sb]);
  // Save-and-resume (text fields only; photos are never stored in the browser draft).
  const draft = useDraft<Draft & { step: number }>('mr-draft-donation', {
    step: 0, org: '', type: 'Manual wheelchair', brand: '', model: '', condition: 'Good', description: '', weightCapacity: '', seatWidth: '', seatDepth: '', overallWidth: '',
    foldable: '', handleMin: '', handleMax: '', wheels: '', region: 'Charlotte', pickupAddress: '', canDeliver: false, availableFrom: '', notes: '',
  });
  const d = draft.value;
  const setD = draft.setValue;
  const step = d.step;
  const setStep = (n: number | ((s: number) => number)) => {
    setD((x) => ({ ...x, step: typeof n === 'function' ? n(x.step) : n }));
    window.scrollTo({ top: 0 });
  };
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const open = useMemo(() => (orgs.data ?? []).filter((o) => o.accepts_donations), [orgs.data]);
  const seated = isSeated(d.type);
  const walking = d.type === 'Walker' || d.type === 'Rollator';

  const validate = (s: number): boolean => {
    const e: Record<string, string> = {};
    if (s === 0 && !d.org) e.org = t('req.org.err');
    if (s === 1) {
      if (d.description.trim().length < 3) e.description = t('don.desc.err');
      if (/[<>]/.test(d.brand + d.model)) e.brand = t('don.brand.err');
    }
    if (s === 2) {
      const cap = Number(d.weightCapacity);
      if (!(cap >= 100 && cap <= 700)) e.weightCapacity = t('don.cap.err');
      if (seated && !(Number(d.seatWidth) >= 12 && Number(d.seatWidth) <= 30)) e.seatWidth = t('don.seatWidth.err');
      if (d.seatDepth && !(Number(d.seatDepth) >= 10 && Number(d.seatDepth) <= 30)) e.seatDepth = t('don.seatDepth.err');
      if (d.overallWidth && !(Number(d.overallWidth) >= 12 && Number(d.overallWidth) <= 40)) e.overallWidth = t('don.width.err');
      if (d.handleMin && d.handleMax && Number(d.handleMin) > Number(d.handleMax)) e.handleMax = t('don.handle.err');
    }
    if (s === 3 && d.pickupAddress.length > 200) e.pickupAddress = t('don.addr.err');
    setErrors(e);
    return Object.keys(e).length === 0;
  };
  const nextStep = () => validate(step) && setStep((s) => Math.min(STEPS.length - 1, s + 1));

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const ok: File[] = [];
    for (const f of Array.from(list)) {
      if (!OK_TYPES.includes(f.type)) {
        toast.error(tf('don.photos.badType', { name: f.name }));
        continue;
      }
      if (f.size > MAX_BYTES) {
        toast.error(tf('don.photos.tooBig', { name: f.name }));
        continue;
      }
      ok.push(f);
    }
    setFiles((cur) => [...cur, ...ok].slice(0, MAX_PHOTOS));
  };

  const submit = async () => {
    setBusy(true);
    try {
      const payload = {
        type: d.type,
        description: d.description.trim(),
        condition: d.condition,
        weightCapacity: Number(d.weightCapacity),
        seatWidth: seated ? Number(d.seatWidth) : null,
        region: d.region,
        notes: d.notes.trim(),
        brand: d.brand.trim(),
        model: d.model.trim(),
        seatDepth: seated ? numOrNull(d.seatDepth) : null,
        overallWidth: numOrNull(d.overallWidth),
        foldable: triBool(d.foldable),
        handleHeightMin: walking ? numOrNull(d.handleMin) : null,
        handleHeightMax: walking ? numOrNull(d.handleMax) : null,
        wheels: walking ? numOrNull(d.wheels) : null,
        canDeliver: d.canDeliver,
        availableFrom: d.availableFrom || null,
        pickupAddress: d.pickupAddress.trim(),
      };
      const id = await rpc<string>(sb, 'mr_submit_donation', { p_org: d.org, p: payload });
      let uploaded = 0;
      let failed = false;
      for (const f of files) {
        // Strip location and device metadata by re-encoding as JPEG.
        const clean = await stripMetadata(f);
        if (!clean) {
          failed = true;
          continue;
        }
        const path = `${uid}/${crypto.randomUUID()}.jpg`;
        const up = await sb.storage.from('equipment-photos').upload(path, clean, { contentType: 'image/jpeg', upsert: false });
        if (up.error) {
          failed = true;
          break;
        }
        await rpc(sb, 'mr_add_photo', { p_org: d.org, p_equipment: id, p_path: path });
        uploaded++;
      }
      draft.clear();
      setFiles([]);
      setDone({ id, uploaded, failed });
      window.scrollTo({ top: 0 });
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
  if (done)
    return (
      <div className="max-w-2xl">
        <div role="status" className="border-l-4 border-accent bg-accent-soft/50 px-5 py-5">
          <h2 ref={doneRef} tabIndex={-1} className="text-2xl font-bold text-ink">{t('don.done.title')}</h2>
          <p className="mt-2 text-lg text-ink-2">{t('req.done.ref')}: <b className="font-mono text-ink">{done.id}</b></p>
          {done.uploaded > 0 && <p className="mt-1 text-lg text-ink-2">{tf('don.done.photos', { n: done.uploaded })}</p>}
          {done.failed && <p className="mt-1 text-lg font-bold text-warn">{t('don.done.photosFailed')}</p>}
        </div>
        <h3 className="mt-8 text-xl font-bold text-ink">{t('req.done.next')}</h3>
        <ol className="mt-3 list-decimal space-y-2 pl-6 text-lg text-ink">
          <li>{t('don.done.1')}</li>
          <li>{t('don.done.2')}</li>
          <li>{t('don.done.3')}</li>
        </ol>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button variant="primary" size="lg" onClick={() => router.push('/account/donations')}>{t('don.done.mine')}</Button>
          <Button size="lg" onClick={() => router.push('/')}>{t('req.done.home')}</Button>
        </div>
      </div>
    );
  if (!open.length)
    return (
      <div className="border-t-2 border-ink/70 pt-5">
        <p className="text-xl font-bold text-ink">{t('form.noOrgs.title')}</p>
        <p className="mt-2 text-lg text-ink-2">
          {t('don.noOrgs.body')} <Link href="/org/register" className="link">{t('don.noOrgs.link')}</Link>.
        </p>
      </div>
    );

  return (
    <div className="max-w-3xl">
      {draft.restored && step > 0 && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-l-4 border-info bg-info-soft/50 px-4 py-3 text-lg text-ink" role="status">
          <span>{t('don.restored')}</span>
          <Button onClick={() => { draft.clear(); setErrors({}); }}>{t('form.startOver')}</Button>
        </div>
      )}
      <ErrorSummary errors={errors} labels={{ org: 'dn-org-first', description: 'dn-desc', brand: 'dn-brand', weightCapacity: 'dn-cap', seatWidth: 'dn-sw', seatDepth: 'dn-sd', overallWidth: 'dn-ow', handleMax: 'dn-hmax', pickupAddress: 'dn-addr' }} />
      <Stepper steps={STEPS.map((k) => t(k))} current={step} />
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (step < STEPS.length - 1) nextStep();
          else submit();
        }}
        className="space-y-6"
      >
        {step === 0 && (
          <fieldset>
            <legend className="mb-3 text-lg font-bold">{t('don.org.legend')}</legend>
            <div className="space-y-2">
              {open.map((o) => (
                <label key={o.id} className="flex min-h-12 cursor-pointer items-start gap-3 rounded border-2 border-line px-4 py-3 hover:bg-sunken has-[:checked]:border-accent has-[:checked]:bg-accent-soft/40">
                  <input id={o.id === open[0]?.id ? 'dn-org-first' : undefined} type="radio" name="org" value={o.id} checked={d.org === o.id} onChange={() => set('org', o.id)} className="mt-1 h-5 w-5 shrink-0 accent-[rgb(var(--accent))]" />
                  <span>
                    <span className="block text-lg font-bold">{o.name}</span>
                    <span className="block text-base text-ink-2">{o.public_address || o.service_regions.join(', ')}</span>
                  </span>
                </label>
              ))}
            </div>
            {errors.org && <p className="mt-2 text-base font-bold text-danger">{errors.org}</p>}
          </fieldset>
        )}

        {step === 1 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <ListingAssistant onApply={(f) => setD((x) => ({ ...x, ...f }))} />
            <Field label={t('don.type')} htmlFor="dn-type">
              <Select id="dn-type" value={d.type} onChange={(e) => set('type', e.target.value as EquipmentType)}>
                {EQUIPMENT_TYPES.map((x) => <option key={x} value={x}>{t(('eq.' + x) as MessageKey)}</option>)}
              </Select>
            </Field>
            <Field label={t('don.condition')} htmlFor="dn-cond" hint={t('don.condition.hint')}>
              <Select id="dn-cond" value={d.condition} onChange={(e) => set('condition', e.target.value)}>
                {CONDITIONS.map((c) => <option key={c} value={c}>{t(('cond.' + c) as MessageKey)}</option>)}
              </Select>
            </Field>
            <Field label={t('don.brand')} htmlFor="dn-brand" optional error={errors.brand}>
              <Input id="dn-brand" value={d.brand} maxLength={60} onChange={(e) => set('brand', e.target.value)} />
            </Field>
            <Field label={t('don.model')} htmlFor="dn-model" optional>
              <Input id="dn-model" value={d.model} maxLength={60} onChange={(e) => set('model', e.target.value)} />
            </Field>
            <Field label={t('don.desc')} htmlFor="dn-desc" className="sm:col-span-2" error={errors.description} hint={t('don.desc.hint')}>
              <Textarea id="dn-desc" value={d.description} maxLength={200} onChange={(e) => set('description', e.target.value)} aria-invalid={!!errors.description} />
            </Field>
          </div>
        )}

        {step === 2 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">{seated ? <MeasureGuide kind="seat" /> : <MeasureGuide kind="walker" />}</div>
            <Field label={t('don.cap')} htmlFor="dn-cap" error={errors.weightCapacity} hint={t('don.cap.hint')}>
              <Input id="dn-cap" type="number" inputMode="numeric" value={d.weightCapacity} onChange={(e) => set('weightCapacity', e.target.value)} aria-invalid={!!errors.weightCapacity} />
            </Field>
            <Field label={t('don.fold')} htmlFor="dn-fold">
              <Select id="dn-fold" value={d.foldable} onChange={(e) => set('foldable', e.target.value)}>
                <option value="">{t('don.notSure')}</option>
                <option value="yes">{t('don.yes')}</option>
                <option value="no">{t('don.no')}</option>
              </Select>
            </Field>
            {seated && (
              <>
                <Field label={t('don.seatWidth')} htmlFor="dn-sw" error={errors.seatWidth} hint={t('don.seatWidth.hint')}>
                  <Input id="dn-sw" type="number" inputMode="numeric" value={d.seatWidth} onChange={(e) => set('seatWidth', e.target.value)} aria-invalid={!!errors.seatWidth} />
                </Field>
                <Field label={t('don.seatDepth')} htmlFor="dn-sd" optional error={errors.seatDepth}>
                  <Input id="dn-sd" type="number" inputMode="numeric" value={d.seatDepth} onChange={(e) => set('seatDepth', e.target.value)} />
                </Field>
              </>
            )}
            <Field label={t('don.width')} htmlFor="dn-ow" optional error={errors.overallWidth} hint={t('don.width.hint')}>
              <Input id="dn-ow" type="number" inputMode="numeric" value={d.overallWidth} onChange={(e) => set('overallWidth', e.target.value)} />
            </Field>
            {walking && (
              <>
                <Field label={t('don.handleMin')} htmlFor="dn-hmin" optional>
                  <Input id="dn-hmin" type="number" inputMode="numeric" value={d.handleMin} onChange={(e) => set('handleMin', e.target.value)} />
                </Field>
                <Field label={t('don.handleMax')} htmlFor="dn-hmax" optional error={errors.handleMax}>
                  <Input id="dn-hmax" type="number" inputMode="numeric" value={d.handleMax} onChange={(e) => set('handleMax', e.target.value)} />
                </Field>
                <Field label={t('don.wheels')} htmlFor="dn-wh" optional>
                  <Select id="dn-wh" value={d.wheels} onChange={(e) => set('wheels', e.target.value)}>
                    <option value="">{t('don.notSure')}</option>
                    {[0, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
                  </Select>
                </Field>
              </>
            )}
            <p className="text-base text-ink-2 sm:col-span-2">{t('don.unknownNote')}</p>
          </div>
        )}

        {step === 3 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('don.region')} htmlFor="dn-region" hint={t('don.region.hint')}>
              <Select id="dn-region" value={d.region} onChange={(e) => set('region', e.target.value)}>
                {REGION_NAMES.map((r) => <option key={r}>{r}</option>)}
              </Select>
            </Field>
            <Field label={t('don.from')} htmlFor="dn-from" optional>
              <Input id="dn-from" type="date" value={d.availableFrom} onChange={(e) => set('availableFrom', e.target.value)} />
            </Field>
            <Field label={t('don.addr')} htmlFor="dn-addr" optional className="sm:col-span-2" error={errors.pickupAddress} hint={t('don.addr.hint')}>
              <Input id="dn-addr" value={d.pickupAddress} maxLength={200} autoComplete="street-address" onChange={(e) => set('pickupAddress', e.target.value)} />
            </Field>
            <div className="sm:col-span-2">
              <Checkbox label={t('don.deliver')} checked={d.canDeliver} onChange={(v) => set('canDeliver', v)} description={t('don.deliver.hint')} />
            </div>
            <Field label={t('don.notes')} htmlFor="dn-notes" optional className="sm:col-span-2">
              <Textarea id="dn-notes" value={d.notes} maxLength={500} onChange={(e) => set('notes', e.target.value)} />
            </Field>
          </div>
        )}

        {step === 4 && (
          <div>
            <p className="mb-4 max-w-2xl text-lg text-ink-2">{tf('don.photos.intro', { n: MAX_PHOTOS })}</p>
            <label className="btn-secondary cursor-pointer focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-[3px] focus-within:outline-[rgb(var(--focus))]">
              <ImagePlus className="h-5 w-5" aria-hidden /> {t('don.photos.choose')}
              <input type="file" accept={OK_TYPES.join(',')} multiple className="sr-only" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} disabled={files.length >= MAX_PHOTOS} />
            </label>
            <p className="mt-2 text-base text-ink-2" aria-live="polite">{tf('don.photos.count', { n: files.length, max: MAX_PHOTOS })}</p>
            <PhotoPreviews files={files} onRemove={(i) => setFiles((x) => x.filter((_, j) => j !== i))} />
          </div>
        )}

        {step === 5 && (
          <>
            <SummaryList
              rows={[
                [t('req.sum.org'), open.find((o) => o.id === d.org)?.name ?? ''],
                [t('don.sum.item'), `${t(('eq.' + d.type) as MessageKey)}${d.brand ? ` · ${d.brand}` : ''}${d.model ? ` ${d.model}` : ''} (${t(('cond.' + d.condition) as MessageKey)})`],
                [t('don.sum.desc'), d.description],
                [t('don.sum.cap'), tf('req.sum.supports.v', { n: d.weightCapacity })],
                ...(seated ? [[t('req.sum.seat'), tf('req.sum.seat.v', { w: d.seatWidth }) + (d.seatDepth ? tf('req.sum.seat.depth', { d: d.seatDepth }) : '')] as [string, string]] : []),
                [t('don.sum.area'), tf('don.sum.area.v', { region: d.region })],
                [t('don.sum.delivery'), d.canDeliver ? t('don.sum.canDeliver') : t('don.sum.collect')],
                [t('don.sum.photos'), String(files.length)],
              ]}
            />
            <div className="flex flex-wrap gap-2">
              {STEPS.slice(0, 5).map((n, i) => (
                <Button key={n} onClick={() => setStep(i)}>{tf('form.change', { step: t(n) })}</Button>
              ))}
            </div>
          </>
        )}

        <div className="flex flex-col-reverse gap-3 border-t border-line pt-6 sm:flex-row sm:justify-between">
          {step > 0 ? (
            <Button size="lg" onClick={() => { setErrors({}); setStep((s) => Math.max(0, s - 1)); }}>
              {tf('form.backTo', { step: t(STEPS[step - 1]!) })}
            </Button>
          ) : (
            <span />
          )}
          <Button variant="primary" size="lg" type="submit" loading={busy}>
            {step < STEPS.length - 1 ? tf('form.continueTo', { step: t(STEPS[step + 1]!) }) : t('don.submit')}
          </Button>
        </div>
      </form>
    </div>
  );
}

/** Optional AI helper: turns a plain description into suggested fields the donor must confirm. */
function ListingAssistant({ onApply }: { onApply: (f: Partial<Draft>) => void }) {
  const t = useT();
  const toast = useToast();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<null | { fields: Partial<Draft>; missing: string[]; questions: string[]; source: string }>(null);
  return (
    <div className="border-l-4 border-line bg-sunken/60 px-4 py-4 sm:col-span-2">
      <label htmlFor="ai-desc" className="flex items-center gap-1.5 text-lg font-bold">
        <Sparkles className="h-5 w-5 text-accent" aria-hidden /> {t('ai.label')} <span className="text-base font-normal text-ink-2">{t('form.optional')}</span>
      </label>
      <Textarea id="ai-desc" className="mt-2" value={text} maxLength={600} onChange={(e) => setText(e.target.value)} placeholder={t('ai.placeholder')} />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button
          loading={busy}
          disabled={text.trim().length < 5}
          onClick={async () => {
            setBusy(true);
            try {
              const r = await fetch('/api/ai/listing', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) });
              const j = await r.json();
              if (!r.ok) throw new Error('ai');
              setResult(j);
            } catch {
              toast.error(t('ai.error'));
            } finally {
              setBusy(false);
            }
          }}
        >
          {t('ai.suggest')}
        </Button>
        <span className="text-base text-ink-2">{t('ai.note')}</span>
      </div>
      {result && (
        <div className="mt-3 border-t border-line pt-3 text-base" role="status">
          <p className="text-base text-ink-2">{result.source === 'claude' ? t('ai.byClaude') : t('ai.byParser')}</p>
          <ul className="mt-1 list-disc pl-5 text-ink">
            {Object.entries(result.fields).map(([k, v]) => <li key={k}>{k}: {String(v)}</li>)}
          </ul>
          {result.missing.length > 0 && <p className="mt-1 text-ink-2"><b>{t('ai.missing')}</b> {result.missing.join(', ')}</p>}
          {result.questions.map((q) => <p key={q} className="text-ink-2">• {q}</p>)}
          <Button variant="subtle" className="mt-3" onClick={() => onApply(result.fields)}>{t('ai.use')}</Button>
        </div>
      )}
    </div>
  );
}

/** Previews of chosen photos. Object URLs are created once per file and revoked on change. */
function PhotoPreviews({ files, onRemove }: { files: File[]; onRemove: (i: number) => void }) {
  const tf = useTf();
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  if (!files.length) return null;
  return (
    <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
      {urls.map((u, i) => (
        <li key={u} className="overflow-hidden rounded border border-line">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={u} alt={tf('don.photos.alt', { n: i + 1 })} className="h-36 w-full object-cover" />
          <button type="button" onClick={() => onRemove(i)} className="flex min-h-12 w-full items-center justify-center gap-2 border-t border-line text-base font-bold text-danger hover:bg-danger-soft/50">
            <Trash2 className="h-5 w-5" aria-hidden /> {tf('don.photos.remove', { n: i + 1 })}
          </button>
        </li>
      ))}
    </ul>
  );
}
