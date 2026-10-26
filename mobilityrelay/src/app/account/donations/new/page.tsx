'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useDraft } from '@/lib/use-draft';
import { ErrorSummary } from '@/components/error-summary';
import { stripMetadata } from '@/lib/strip-metadata';
import { ImagePlus, Sparkles, Trash2 } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthGate, Breadcrumbs } from '@/components/auth-gate';
import { Button, Card, Checkbox, Field, Input, PageHeader, Select, Skeleton, Textarea } from '@/components/ui/primitives';
import { MeasureGuide } from '@/components/measure-guide';
import { Stepper, numOrNull, triBool } from '@/components/stepper';
import { useToast } from '@/components/ui/toast';
import { publicOrganizations } from '@/lib/platform/api';
import { rpc } from '@/lib/supabase/client';
import { useAsync } from '@/lib/use-async';
import { REGION_NAMES } from '@/lib/engine/geo';
import { EQUIPMENT_TYPES, isSeated, type EquipmentType } from '@/lib/engine/types';
import { CONDITIONS } from '@/lib/domain/types';

const STEPS = ['Organization', 'The item', 'Measurements', 'Pickup details', 'Photos', 'Check and send'];
const MAX_PHOTOS = 6;
const MAX_BYTES = 5 * 1024 * 1024;
const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export default function NewDonationPage() {
  return (
    <>
      <Breadcrumbs items={[{ href: '/account', label: 'Account' }, { href: '/account/donations', label: 'My donations' }, { label: 'Donate an item' }]} />
      <PageHeader title="Donate an item" description="Your donation is reviewed and inspected by the organization you choose. It is never offered to anyone until staff approve it." />
      <AuthGate title="Donating equipment">{({ sb, session }) => <DonationWizard sb={sb} uid={session.user.id} />}</AuthGate>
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
  const toast = useToast();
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
    if (s === 0 && !d.org) e.org = 'Choose an organization';
    if (s === 1) {
      if (d.description.trim().length < 3) e.description = 'Add a short description';
      if (/[<>]/.test(d.brand + d.model)) e.brand = 'No < or > characters';
    }
    if (s === 2) {
      const cap = Number(d.weightCapacity);
      if (!(cap >= 100 && cap <= 700)) e.weightCapacity = 'Enter the rated weight capacity (100–700 lb). It is usually on a label under the seat or on the frame.';
      if (seated && !(Number(d.seatWidth) >= 12 && Number(d.seatWidth) <= 30)) e.seatWidth = 'Seat width (12–30 in) is required for wheelchairs';
      if (d.seatDepth && !(Number(d.seatDepth) >= 10 && Number(d.seatDepth) <= 30)) e.seatDepth = '10–30 in';
      if (d.overallWidth && !(Number(d.overallWidth) >= 12 && Number(d.overallWidth) <= 40)) e.overallWidth = '12–40 in';
      if (d.handleMin && d.handleMax && Number(d.handleMin) > Number(d.handleMax)) e.handleMax = 'Maximum must be at least the minimum';
    }
    if (s === 3 && d.pickupAddress.length > 200) e.pickupAddress = 'Keep under 200 characters';
    setErrors(e);
    return Object.keys(e).length === 0;
  };
  const nextStep = () => validate(step) && setStep((s) => Math.min(STEPS.length - 1, s + 1));

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const ok: File[] = [];
    for (const f of Array.from(list)) {
      if (!OK_TYPES.includes(f.type)) {
        toast.error(`${f.name}: use JPEG, PNG or WebP images.`);
        continue;
      }
      if (f.size > MAX_BYTES) {
        toast.error(`${f.name}: images must be 5 MB or smaller.`);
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
      for (const f of files) {
        // Strip location and device metadata by re-encoding as JPEG.
        const clean = await stripMetadata(f);
        if (!clean) {
          toast.error('A photo could not be read and was skipped.');
          continue;
        }
        const path = `${uid}/${crypto.randomUUID()}.jpg`;
        const up = await sb.storage.from('equipment-photos').upload(path, clean, { contentType: 'image/jpeg', upsert: false });
        if (up.error) {
          toast.error(`A photo could not be uploaded (${up.error.message}). You can add photos later.`);
          break;
        }
        await rpc(sb, 'mr_add_photo', { p_org: d.org, p_equipment: id, p_path: path });
        uploaded++;
      }
      toast.success(`Donation ${id} submitted${uploaded ? ` with ${uploaded} photo${uploaded === 1 ? '' : 's'}` : ''}. The organization will inspect it before it is offered to anyone.`);
      draft.clear();
      router.push('/account/donations');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not submit the donation');
    } finally {
      setBusy(false);
    }
  };

  if (orgs.loading) return <Skeleton className="h-64" />;
  if (orgs.error) return <p role="alert" className="text-danger">{orgs.error}</p>;
  if (!open.length)
    return (
      <Card className="p-5">
        <p className="font-bold text-ink">No verified organization is accepting donations yet.</p>
        <p className="mt-1 text-sm text-ink-2">
          MobilityRelay only routes donations to organizations that have passed verification, so equipment is always inspected by real staff. If you run an equipment-reuse program, you can{' '}
          <Link href="/org/register" className="font-medium text-accent hover:underline">register your organization</Link>.
        </p>
      </Card>
    );

  return (
    <Card className="p-5">
      {draft.restored && step > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md bg-info-soft p-3 text-base text-info" role="status">
          <span>We kept the answers you started earlier on this device. Photos need to be added again.</span>
          <Button size="sm" onClick={() => { draft.clear(); setErrors({}); }}>Start over</Button>
        </div>
      )}
      <ErrorSummary errors={errors} />
      <Stepper steps={STEPS} current={step} />
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (step < STEPS.length - 1) nextStep();
          else submit();
        }}
        className="space-y-4"
      >
        {step === 0 && (
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Which organization should receive it?</legend>
            <div className="space-y-2">
              {open.map((o) => (
                <label key={o.id} className="flex cursor-pointer items-start gap-3 rounded border border-line p-3 hover:bg-sunken has-[:checked]:border-accent has-[:checked]:bg-accent-soft/40">
                  <input type="radio" name="org" value={o.id} checked={d.org === o.id} onChange={() => set('org', o.id)} className="mt-1" />
                  <span>
                    <span className="block font-medium">{o.name}</span>
                    <span className="block text-xs text-ink-2">{o.public_address || o.service_regions.join(', ')}</span>
                  </span>
                </label>
              ))}
            </div>
            {errors.org && <p className="mt-1 text-xs font-medium text-danger" role="alert">{errors.org}</p>}
          </fieldset>
        )}

        {step === 1 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <ListingAssistant onApply={(f) => setD((x) => ({ ...x, ...f }))} />
            <Field label="Equipment type" htmlFor="dn-type">
              <Select id="dn-type" value={d.type} onChange={(e) => set('type', e.target.value as EquipmentType)}>
                {EQUIPMENT_TYPES.map((t) => <option key={t}>{t}</option>)}
              </Select>
            </Field>
            <Field label="Condition" htmlFor="dn-cond" hint="Staff confirm condition at inspection.">
              <Select id="dn-cond" value={d.condition} onChange={(e) => set('condition', e.target.value)}>
                {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
              </Select>
            </Field>
            <Field label="Brand" htmlFor="dn-brand" optional error={errors.brand}>
              <Input id="dn-brand" value={d.brand} maxLength={60} onChange={(e) => set('brand', e.target.value)} />
            </Field>
            <Field label="Model" htmlFor="dn-model" optional>
              <Input id="dn-model" value={d.model} maxLength={60} onChange={(e) => set('model', e.target.value)} />
            </Field>
            <Field label="Description" htmlFor="dn-desc" className="sm:col-span-2" error={errors.description} hint="What it is and anything a coordinator should know (missing parts, wear).">
              <Textarea id="dn-desc" value={d.description} maxLength={200} onChange={(e) => set('description', e.target.value)} aria-invalid={!!errors.description} />
            </Field>
          </div>
        )}

        {step === 2 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">{seated ? <MeasureGuide kind="seat" /> : <MeasureGuide kind="walker" />}</div>
            <Field label="Weight limit (pounds)" htmlFor="dn-cap" error={errors.weightCapacity} hint="Find it on a label on the frame (often under the seat or on a leg) or in the manual. If there is no label, check the manual or the maker’s website. Staff confirm it again during inspection. Please do not guess.">
              <Input id="dn-cap" type="number" inputMode="numeric" value={d.weightCapacity} onChange={(e) => set('weightCapacity', e.target.value)} aria-invalid={!!errors.weightCapacity} />
            </Field>
            <Field label="Folds?" htmlFor="dn-fold">
              <Select id="dn-fold" value={d.foldable} onChange={(e) => set('foldable', e.target.value)}>
                <option value="">Not sure</option>
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </Select>
            </Field>
            {seated && (
              <>
                <Field label="Seat width (in)" htmlFor="dn-sw" error={errors.seatWidth} hint="Measured across the seat between the armrests.">
                  <Input id="dn-sw" type="number" inputMode="numeric" value={d.seatWidth} onChange={(e) => set('seatWidth', e.target.value)} aria-invalid={!!errors.seatWidth} />
                </Field>
                <Field label="Seat depth (in)" htmlFor="dn-sd" optional error={errors.seatDepth}>
                  <Input id="dn-sd" type="number" inputMode="numeric" value={d.seatDepth} onChange={(e) => set('seatDepth', e.target.value)} />
                </Field>
              </>
            )}
            <Field label="Overall open width (in)" htmlFor="dn-ow" optional error={errors.overallWidth} hint="Helps match people with narrow doorways.">
              <Input id="dn-ow" type="number" inputMode="numeric" value={d.overallWidth} onChange={(e) => set('overallWidth', e.target.value)} />
            </Field>
            {walking && (
              <>
                <Field label="Lowest handle height (in)" htmlFor="dn-hmin" optional>
                  <Input id="dn-hmin" type="number" inputMode="numeric" value={d.handleMin} onChange={(e) => set('handleMin', e.target.value)} />
                </Field>
                <Field label="Highest handle height (in)" htmlFor="dn-hmax" optional error={errors.handleMax}>
                  <Input id="dn-hmax" type="number" inputMode="numeric" value={d.handleMax} onChange={(e) => set('handleMax', e.target.value)} />
                </Field>
                <Field label="Number of wheels" htmlFor="dn-wh" optional>
                  <Select id="dn-wh" value={d.wheels} onChange={(e) => set('wheels', e.target.value)}>
                    <option value="">Not sure</option>
                    {[0, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
                  </Select>
                </Field>
              </>
            )}
            <p className="text-xs text-ink-3 sm:col-span-2">Measurements you skip are recorded as unknown. Equipment is only matched to needs it can be shown to meet, so more detail means more possible matches.</p>
          </div>
        )}

        {step === 3 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="General area (town)" htmlFor="dn-region" hint="Shown publicly only as an approximate area.">
              <Select id="dn-region" value={d.region} onChange={(e) => set('region', e.target.value)}>
                {REGION_NAMES.map((r) => <option key={r}>{r}</option>)}
              </Select>
            </Field>
            <Field label="Available from" htmlFor="dn-from" optional>
              <Input id="dn-from" type="date" value={d.availableFrom} onChange={(e) => set('availableFrom', e.target.value)} />
            </Field>
            <Field label="Pickup address" htmlFor="dn-addr" optional className="sm:col-span-2" error={errors.pickupAddress} hint="Private. Only the organization’s coordinators can see it, to arrange collection. Never shown on maps or listings.">
              <Input id="dn-addr" value={d.pickupAddress} maxLength={200} autoComplete="street-address" onChange={(e) => set('pickupAddress', e.target.value)} />
            </Field>
            <div className="sm:col-span-2">
              <Checkbox label="I can deliver the item (to the organization or a recipient)" checked={d.canDeliver} onChange={(v) => set('canDeliver', v)} description="Otherwise the organization arranges collection." />
            </div>
            <Field label="Notes for the coordinator" htmlFor="dn-notes" optional className="sm:col-span-2">
              <Textarea id="dn-notes" value={d.notes} maxLength={500} onChange={(e) => set('notes', e.target.value)} />
            </Field>
          </div>
        )}

        {step === 4 && (
          <div>
            <p className="mb-2 text-sm text-ink-2">Add up to {MAX_PHOTOS} photos (JPEG, PNG or WebP, 5 MB each). Photos are shown on the public listing only after the organization approves the item. Location and camera details are removed before upload. Please avoid people, house numbers or personal items in the frame.</p>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded border border-line bg-surface px-4 py-2 text-sm font-medium hover:bg-sunken focus-within:ring-2 focus-within:ring-focus">
              <ImagePlus className="h-4 w-4" aria-hidden /> Choose photos
              <input type="file" accept={OK_TYPES.join(',')} multiple className="sr-only" onChange={(e) => addFiles(e.target.files)} disabled={files.length >= MAX_PHOTOS} />
            </label>
            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {files.map((f, i) => (
                <li key={i} className="relative overflow-hidden rounded border border-line">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={URL.createObjectURL(f)} alt={`Selected photo ${i + 1}`} className="h-32 w-full object-cover" />
                  <button type="button" onClick={() => setFiles((x) => x.filter((_, j) => j !== i))} className="absolute right-1 top-1 rounded bg-surface/90 p-1 text-danger" aria-label={`Remove photo ${i + 1}`}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {step === 5 && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-ink-2">Organization</dt><dd>{open.find((o) => o.id === d.org)?.name}</dd>
            <dt className="text-ink-2">Item</dt><dd>{d.type}{d.brand ? ` · ${d.brand}` : ''}{d.model ? ` ${d.model}` : ''} ({d.condition})</dd>
            <dt className="text-ink-2">Description</dt><dd>{d.description}</dd>
            <dt className="text-ink-2">Capacity</dt><dd>{d.weightCapacity} lb</dd>
            {seated && (<><dt className="text-ink-2">Seat</dt><dd>{d.seatWidth} in wide{d.seatDepth ? `, ${d.seatDepth} in deep` : ''}</dd></>)}
            <dt className="text-ink-2">Area</dt><dd>{d.region} (approximate on public listings)</dd>
            <dt className="text-ink-2">Delivery</dt><dd>{d.canDeliver ? 'You can deliver' : 'Needs collection'}</dd>
            <dt className="text-ink-2">Photos</dt><dd>{files.length}</dd>
          </dl>
        )}

        <div className="flex flex-wrap justify-between gap-2 border-t border-line pt-4">
          <Button onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
            {step > 0 ? `Back to ${STEPS[step - 1]!.toLowerCase()}` : 'Back'}
          </Button>
          <Button variant="primary" size="lg" type="submit" loading={busy}>
            {step < STEPS.length - 1 ? `Continue to ${STEPS[step + 1]!.toLowerCase()}` : 'Send for inspection'}
          </Button>
        </div>
      </form>
    </Card>
  );
}

/** Optional AI helper: turns a plain description into suggested fields the donor must confirm. */
function ListingAssistant({ onApply }: { onApply: (f: Partial<Draft>) => void }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<null | { fields: Partial<Draft>; missing: string[]; questions: string[]; source: string }>(null);
  return (
    <div className="rounded-md border border-line bg-sunken p-3 sm:col-span-2">
      <label htmlFor="ai-desc" className="flex items-center gap-1.5 text-sm font-medium">
        <Sparkles className="h-4 w-4 text-accent" aria-hidden /> Describe it in your own words <span className="font-normal text-ink-3">(optional)</span>
      </label>
      <Textarea id="ai-desc" className="mt-1.5" value={text} maxLength={600} onChange={(e) => setText(e.target.value)} placeholder="e.g. Drive folding wheelchair, 18 inch seat, holds 300 lbs, barely used" />
      <div className="mt-2 flex items-center gap-2">
        <Button
          size="sm"
          loading={busy}
          disabled={text.trim().length < 5}
          onClick={async () => {
            setBusy(true);
            try {
              const r = await fetch('/api/ai/listing', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) });
              const j = await r.json();
              if (!r.ok) throw new Error(j.error ?? 'Could not read the description');
              setResult(j);
            } catch (e) {
              toast.error(e instanceof Error ? e.message : 'Assistant unavailable');
            } finally {
              setBusy(false);
            }
          }}
        >
          Suggest fields
        </Button>
        <span className="text-xs text-ink-3">Suggestions only use what you wrote. You review every field.</span>
      </div>
      {result && (
        <div className="mt-3 rounded border border-line bg-surface p-3 text-sm" role="status">
          <p className="text-xs text-ink-3">{result.source === 'claude' ? 'Suggested by Claude (AI). Check before using.' : 'Suggested by the built-in text parser.'}</p>
          <ul className="mt-1 list-disc pl-5 text-ink-2">
            {Object.entries(result.fields).map(([k, v]) => <li key={k}>{k}: {String(v)}</li>)}
          </ul>
          {result.missing.length > 0 && <p className="mt-1 text-ink-2"><b>Still needed:</b> {result.missing.join(', ')}</p>}
          {result.questions.map((q) => <p key={q} className="text-ink-2">• {q}</p>)}
          <Button size="sm" variant="subtle" className="mt-2" onClick={() => onApply(result.fields)}>Use these suggestions</Button>
        </div>
      )}
    </div>
  );
}
