'use client';

import { useEffect, useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button, Checkbox, Field, Input, Select, Textarea } from '@/components/ui/primitives';
import { useWorkspace } from '@/lib/data/workspace';
import { formatZodError, requestInput } from '@/lib/domain/schemas';
import type { RecipientRequest } from '@/lib/domain/types';
import { REGION_NAMES } from '@/lib/engine/geo';
import { EQUIPMENT_TYPES, isSeated, type EquipmentType, type Urgency } from '@/lib/engine/types';

interface Draft {
  pseudonym: string;
  acceptedTypes: EquipmentType[];
  weightRequirement: string;
  seatWidth: string;
  urgency: Urgency;
  region: string;
  notes: string;
  verified: boolean;
  doorway: string;
  seatDepth: string;
  handle: string;
  foldable: boolean;
  delivery: boolean;
  maxTravel: string;
  neededBy: string;
  prefCondition: string;
  assisted: boolean;
  consent: boolean;
}
const blankNeeds = { doorway: '', seatDepth: '', handle: '', foldable: false, delivery: false, maxTravel: '', neededBy: '', prefCondition: '' };
const blank: Draft = { pseudonym: '', acceptedTypes: ['Manual wheelchair'], weightRequirement: '180', seatWidth: '18', urgency: 1, region: 'Charlotte', notes: '', verified: false, assisted: false, consent: false, ...blankNeeds };
const num = (v: string) => (v.trim() === '' ? null : Number(v));

export function RequestForm({ open, onOpenChange, editing, onSaved }: { open: boolean; onOpenChange: (v: boolean) => void; editing?: RecipientRequest | null; onSaved?: (id: string) => void }) {
  const { run } = useWorkspace();
  const [d, setD] = useState<Draft>(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setErrors({});
    setD(
      editing
        ? {
            pseudonym: editing.pseudonym,
            acceptedTypes: editing.acceptedTypes,
            weightRequirement: String(editing.weightRequirement),
            seatWidth: editing.seatWidth != null ? String(editing.seatWidth) : '18',
            urgency: editing.urgency,
            region: editing.region,
            notes: editing.notes,
            verified: editing.verification === 'verified',
            doorway: editing.needs?.maxOverallWidth != null ? String(editing.needs.maxOverallWidth) : '',
            seatDepth: editing.needs?.seatDepth != null ? String(editing.needs.seatDepth) : '',
            handle: editing.needs?.handleHeight != null ? String(editing.needs.handleHeight) : '',
            foldable: !!editing.needs?.needsFoldable,
            delivery: !!editing.needs?.needsDelivery,
            maxTravel: editing.needs?.maxTravelMiles != null ? String(editing.needs.maxTravelMiles) : '',
            neededBy: editing.needs?.neededBy ?? '',
            prefCondition: editing.needs?.prefs?.minCondition ?? '',
            assisted: false,
            consent: true,
          }
        : blank,
    );
  }, [open, editing]);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const seated = d.acceptedTypes.some(isSeated);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const input = {
      pseudonym: d.pseudonym,
      acceptedTypes: d.acceptedTypes,
      weightRequirement: d.weightRequirement === '' ? NaN : Number(d.weightRequirement),
      seatWidth: seated ? (d.seatWidth === '' ? null : Number(d.seatWidth)) : null,
      urgency: d.urgency,
      region: d.region,
      notes: d.notes,
      verified: d.verified,
      ...(d.assisted ? { assisted: true } : {}),
      needs: {
        maxOverallWidth: num(d.doorway),
        seatDepth: seated ? num(d.seatDepth) : null,
        handleHeight: num(d.handle),
        needsFoldable: d.foldable || null,
        needsDelivery: d.delivery || null,
        maxTravelMiles: d.delivery ? null : num(d.maxTravel),
        neededBy: d.neededBy || null,
        prefs: d.prefCondition ? { minCondition: d.prefCondition as 'Like new' | 'Good' | 'Fair' } : null,
      },
    };
    const parsed = requestInput.safeParse(input);
    const extra: Record<string, string> = {};
    if (!editing && d.assisted && !d.consent) extra.consent = 'Confirm that the person agreed to share this information before you enter it for them.';
    if (!parsed.success || Object.keys(extra).length) {
      setErrors({ ...(parsed.success ? {} : formatZodError(parsed.error)), ...extra });
      return;
    }
    setErrors({});
    setBusy(true);
    const res = await run(editing ? { type: 'request.update', id: editing.id, input } : { type: 'request.create', input });
    setBusy(false);
    if (res) {
      onOpenChange(false);
      if (res.id) onSaved?.(res.id);
    }
  };
  const err = (k: string) => errors[k];

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? `Edit ${editing.id}` : 'Add recipient request'}
      description="Record logistical requirements only. MobilityRelay is a coordination aid, not a medical suitability tool: a caseworker or clinician decides what equipment a person needs."
      wide
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="request-form" loading={busy}>
            {editing ? 'Save changes' : 'Add request'}
          </Button>
        </>
      }
    >
      <form id="request-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label="Initials or pseudonym" htmlFor="rq-who" error={err('pseudonym')} hint="Initials only, such as “J.M.”. Never a full name, phone number or email.">
          <Input id="rq-who" value={d.pseudonym} maxLength={12} onChange={(e) => set('pseudonym', e.target.value)} aria-invalid={!!err('pseudonym')} autoComplete="off" />
        </Field>
        <Field label="Urgency" htmlFor="rq-urg" error={err('urgency')} hint="Urgent: for example, hospital discharge this week.">
          <Select id="rq-urg" value={d.urgency} onChange={(e) => set('urgency', Number(e.target.value) as Urgency)}>
            <option value={1}>Routine</option>
            <option value={2}>Soon</option>
            <option value={3}>Urgent</option>
          </Select>
        </Field>
        <fieldset className="sm:col-span-2">
          <legend className="mb-1.5 text-sm font-medium text-ink">Acceptable equipment types</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {EQUIPMENT_TYPES.map((t) => (
              <Checkbox
                key={t}
                label={t}
                checked={d.acceptedTypes.includes(t)}
                onChange={(v) => set('acceptedTypes', v ? [...d.acceptedTypes, t] : d.acceptedTypes.filter((x) => x !== t))}
              />
            ))}
          </div>
          {err('acceptedTypes') && (
            <p className="mt-1 text-xs font-medium text-danger" role="alert">
              {err('acceptedTypes')}
            </p>
          )}
        </fieldset>
        <Field label="Weight the equipment must support (lb)" htmlFor="rq-w" error={err('weightRequirement')}>
          <Input id="rq-w" type="number" inputMode="numeric" min={40} max={700} value={d.weightRequirement} onChange={(e) => set('weightRequirement', e.target.value)} aria-invalid={!!err('weightRequirement')} />
        </Field>
        <Field label="Seat width needed (in)" htmlFor="rq-seat" error={err('seatWidth')} hint={seated ? 'Wheelchairs match within 1 inch.' : 'Only used for wheelchair types.'}>
          <Input id="rq-seat" type="number" inputMode="numeric" min={12} max={30} value={seated ? d.seatWidth : ''} disabled={!seated} onChange={(e) => set('seatWidth', e.target.value)} aria-invalid={!!err('seatWidth')} />
        </Field>
        <Field label="General location" htmlFor="rq-region" error={err('region')} hint="Town only. No street addresses.">
          <Select id="rq-region" value={d.region} onChange={(e) => set('region', e.target.value)}>
            {REGION_NAMES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </Select>
        </Field>
        <div className="flex items-end">
          {!editing && <Checkbox label="I have verified this request" description="Unverified requests are not matched." checked={d.verified} onChange={(v) => set('verified', v)} />}
        </div>
        {!editing && (
          <fieldset className="sm:col-span-2 rounded border border-line p-3">
            <legend className="px-1 text-base font-bold text-ink">Entering this for someone? (assisted request)</legend>
            <Checkbox label="I am entering this request on the person’s behalf (by phone, in person, or with their helper)" checked={d.assisted} onChange={(v) => set('assisted', v)} />
            {d.assisted && (
              <>
                <Checkbox
                  label="The person (or the helper they chose) agreed that we may record these details to find equipment for them"
                  description="This is recorded in the audit trail. It does not give anyone access to the person’s own account."
                  checked={d.consent}
                  onChange={(v) => set('consent', v)}
                />
                {err('consent') && <p className="text-sm font-bold text-danger" role="alert">{err('consent')}</p>}
              </>
            )}
          </fieldset>
        )}
        <Field label="Notes" htmlFor="rq-notes" optional error={err('notes')} className="sm:col-span-2" hint="Logistics only (pickup constraints, preferences). Do not enter diagnoses or medical history.">
          <Textarea id="rq-notes" value={d.notes} maxLength={300} onChange={(e) => set('notes', e.target.value)} aria-invalid={!!err('notes')} />
        </Field>
        <details className="sm:col-span-2 rounded border border-line p-3" open={!!(d.doorway || d.seatDepth || d.handle || d.foldable || d.delivery || d.maxTravel || d.neededBy || d.prefCondition)}>
          <summary className="cursor-pointer text-sm font-medium text-ink">More requirements (optional)</summary>
          <p className="mt-2 text-xs text-ink-2">Filled-in requirements are mandatory: equipment that does not meet them, or whose measurement is unknown, is never proposed. Preferred condition is only a preference.</p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <Field label="Narrowest doorway (in)" htmlFor="rq-door" error={err('needs.maxOverallWidth')}><Input id="rq-door" type="number" inputMode="numeric" value={d.doorway} onChange={(e) => set('doorway', e.target.value)} /></Field>
            {seated && <Field label="Seat depth (in, ±2)" htmlFor="rq-depth" error={err('needs.seatDepth')}><Input id="rq-depth" type="number" inputMode="numeric" value={d.seatDepth} onChange={(e) => set('seatDepth', e.target.value)} /></Field>}
            <Field label="Handle height (in)" htmlFor="rq-handle" hint="Walkers and rollators." error={err('needs.handleHeight')}><Input id="rq-handle" type="number" inputMode="numeric" value={d.handle} onChange={(e) => set('handle', e.target.value)} /></Field>
            <Field label="Needed by" htmlFor="rq-by" error={err('needs.neededBy')}><Input id="rq-by" type="date" value={d.neededBy} onChange={(e) => set('neededBy', e.target.value)} /></Field>
            <Checkbox label="Must fold" checked={d.foldable} onChange={(v) => set('foldable', v)} />
            <Checkbox label="Needs delivery (can’t travel)" checked={d.delivery} onChange={(v) => set('delivery', v)} />
            {!d.delivery && <Field label="Max travel (miles)" htmlFor="rq-travel" error={err('needs.maxTravelMiles')}><Input id="rq-travel" type="number" inputMode="numeric" value={d.maxTravel} onChange={(e) => set('maxTravel', e.target.value)} /></Field>}
            <Field label="Preferred condition" htmlFor="rq-pc"><Select id="rq-pc" value={d.prefCondition} onChange={(e) => set('prefCondition', e.target.value)}><option value="">No preference</option><option>Like new</option><option>Good</option><option>Fair</option></Select></Field>
          </div>
        </details>
      </form>
    </Dialog>
  );
}
