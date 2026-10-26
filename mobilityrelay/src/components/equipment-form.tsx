'use client';

import { useEffect, useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button, Field, Input, Select, Textarea } from '@/components/ui/primitives';
import { useWorkspace } from '@/lib/data/workspace';
import { equipmentInput, formatZodError } from '@/lib/domain/schemas';
import { CONDITIONS, type Condition, type Equipment } from '@/lib/domain/types';
import { REGION_NAMES } from '@/lib/engine/geo';
import { EQUIPMENT_TYPES, isSeated, type EquipmentType } from '@/lib/engine/types';

interface Draft {
  type: EquipmentType;
  description: string;
  condition: Condition;
  weightCapacity: string;
  seatWidth: string;
  region: string;
  lat: string;
  lng: string;
  notes: string;
  brand: string;
  seatDepth: string;
  overallWidth: string;
  foldable: string;
  handleMin: string;
  handleMax: string;
  brakes: string;
  canDeliver: boolean;
}
const blankSpecs = { brand: '', seatDepth: '', overallWidth: '', foldable: '', handleMin: '', handleMax: '', brakes: '', canDeliver: false };
const blank: Draft = { type: 'Manual wheelchair', description: '', condition: 'Good', weightCapacity: '300', seatWidth: '18', region: 'Charlotte', lat: '', lng: '', notes: '', ...blankSpecs };
const num = (v: string) => (v.trim() === '' ? null : Number(v));
const tri = (v: string) => (v === 'yes' ? true : v === 'no' ? false : null);
const fromTri = (v: boolean | null | undefined) => (v === true ? 'yes' : v === false ? 'no' : '');
const str = (v: number | null | undefined) => (v != null ? String(v) : '');

export function EquipmentForm({ open, onOpenChange, editing, onSaved }: { open: boolean; onOpenChange: (v: boolean) => void; editing?: Equipment | null; onSaved?: (id: string) => void }) {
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
            type: editing.type,
            description: editing.description,
            condition: editing.condition,
            weightCapacity: String(editing.weightCapacity),
            seatWidth: editing.seatWidth != null ? String(editing.seatWidth) : '18',
            region: editing.region,
            lat: editing.location ? String(editing.location.lat) : '',
            lng: editing.location ? String(editing.location.lng) : '',
            notes: editing.notes,
            brand: editing.specs?.brand ?? '',
            seatDepth: str(editing.specs?.seatDepth),
            overallWidth: str(editing.specs?.overallWidth),
            foldable: fromTri(editing.specs?.foldable),
            handleMin: str(editing.specs?.handleHeightMin),
            handleMax: str(editing.specs?.handleHeightMax),
            brakes: fromTri(editing.specs?.brakesChecked),
            canDeliver: !!editing.specs?.canDeliver,
          }
        : blank,
    );
  }, [open, editing]);

  const seated = isSeated(d.type);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const hasLoc = d.lat.trim() !== '' || d.lng.trim() !== '';
    const input = {
      type: d.type,
      description: d.description,
      condition: d.condition,
      weightCapacity: d.weightCapacity === '' ? NaN : Number(d.weightCapacity),
      seatWidth: seated ? (d.seatWidth === '' ? null : Number(d.seatWidth)) : null,
      region: d.region,
      location: hasLoc ? { lat: Number(d.lat), lng: Number(d.lng) } : null,
      notes: d.notes,
      specs: {
        brand: d.brand.trim() || undefined,
        seatDepth: seated ? num(d.seatDepth) : null,
        overallWidth: num(d.overallWidth),
        foldable: tri(d.foldable),
        handleHeightMin: seated ? null : num(d.handleMin),
        handleHeightMax: seated ? null : num(d.handleMax),
        brakesChecked: tri(d.brakes),
        canDeliver: d.canDeliver || null,
      },
    };
    const parsed = equipmentInput.safeParse(input);
    if (!parsed.success) {
      setErrors(formatZodError(parsed.error));
      return;
    }
    setErrors({});
    setBusy(true);
    const res = await run(editing ? { type: 'equipment.update', id: editing.id, input } : { type: 'equipment.create', input });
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
      title={editing ? `Edit ${editing.id}` : 'Add donated equipment'}
      description={editing ? 'Changing type, seat width, weight capacity or condition of an approved item sends it back to inspection.' : 'New items start as pending inspection and are never matched until a coordinator approves them.'}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="equipment-form" loading={busy}>
            {editing ? 'Save changes' : 'Add equipment'}
          </Button>
        </>
      }
    >
      <form id="equipment-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label="Equipment type" htmlFor="eq-type" error={err('type')}>
          <Select id="eq-type" value={d.type} onChange={(e) => set('type', e.target.value as EquipmentType)}>
            {EQUIPMENT_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        </Field>
        <Field label="Condition" htmlFor="eq-cond" error={err('condition')}>
          <Select id="eq-cond" value={d.condition} onChange={(e) => set('condition', e.target.value as Condition)}>
            {CONDITIONS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Field label="Description" htmlFor="eq-desc" error={err('description')} className="sm:col-span-2" hint="Short and practical, e.g. “Folding chair, swing-away footrests”.">
          <Input id="eq-desc" value={d.description} onChange={(e) => set('description', e.target.value)} maxLength={200} aria-invalid={!!err('description')} aria-describedby={err('description') ? 'eq-desc-error' : 'eq-desc-hint'} />
        </Field>
        <Field label="Weight capacity (lb)" htmlFor="eq-cap" error={err('weightCapacity')}>
          <Input id="eq-cap" inputMode="numeric" type="number" min={100} max={700} step={10} value={d.weightCapacity} onChange={(e) => set('weightCapacity', e.target.value)} aria-invalid={!!err('weightCapacity')} />
        </Field>
        <Field label="Seat width (in)" htmlFor="eq-seat" error={err('seatWidth')} hint={seated ? 'Required for wheelchairs and transport chairs.' : 'Not used for this type.'}>
          <Input id="eq-seat" inputMode="numeric" type="number" min={12} max={30} value={seated ? d.seatWidth : ''} disabled={!seated} onChange={(e) => set('seatWidth', e.target.value)} aria-invalid={!!err('seatWidth')} />
        </Field>
        <Field label="Pickup region" htmlFor="eq-region" error={err('region')}>
          <Select id="eq-region" value={d.region} onChange={(e) => set('region', e.target.value)}>
            {REGION_NAMES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Latitude" htmlFor="eq-lat" optional error={err('location.lat') ?? err('location')}>
            <Input id="eq-lat" inputMode="decimal" value={d.lat} onChange={(e) => set('lat', e.target.value)} placeholder="35.2271" />
          </Field>
          <Field label="Longitude" htmlFor="eq-lng" optional error={err('location.lng')}>
            <Input id="eq-lng" inputMode="decimal" value={d.lng} onChange={(e) => set('lng', e.target.value)} placeholder="-80.8431" />
          </Field>
        </div>
        <Field label="Notes" htmlFor="eq-notes" optional error={err('notes')} className="sm:col-span-2" hint="Logistics only. No donor or recipient personal details.">
          <Textarea id="eq-notes" value={d.notes} onChange={(e) => set('notes', e.target.value)} maxLength={500} />
        </Field>
        <details className="sm:col-span-2 rounded border border-line p-3" open={!!(d.brand || d.seatDepth || d.overallWidth || d.foldable || d.handleMin || d.handleMax || d.brakes || d.canDeliver)}>
          <summary className="cursor-pointer text-[13px] font-medium text-ink">Detailed specifications (optional)</summary>
          <p className="mt-2 text-xs text-ink-2">Unknown measurements are fine, but a request that requires one (for example a doorway width) will not be matched with an item whose measurement is unknown.</p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <Field label="Brand" htmlFor="eq-brand" error={err('specs.brand')}><Input id="eq-brand" value={d.brand} maxLength={60} onChange={(e) => set('brand', e.target.value)} /></Field>
            <Field label="Overall width (in)" htmlFor="eq-ow" error={err('specs.overallWidth')}><Input id="eq-ow" type="number" inputMode="numeric" value={d.overallWidth} onChange={(e) => set('overallWidth', e.target.value)} /></Field>
            {seated ? (
              <Field label="Seat depth (in)" htmlFor="eq-sd" error={err('specs.seatDepth')}><Input id="eq-sd" type="number" inputMode="numeric" value={d.seatDepth} onChange={(e) => set('seatDepth', e.target.value)} /></Field>
            ) : (
              <>
                <Field label="Handle height min (in)" htmlFor="eq-hmin" error={err('specs.handleHeightMin')}><Input id="eq-hmin" type="number" inputMode="numeric" value={d.handleMin} onChange={(e) => set('handleMin', e.target.value)} /></Field>
                <Field label="Handle height max (in)" htmlFor="eq-hmax" error={err('specs.handleHeightMax')}><Input id="eq-hmax" type="number" inputMode="numeric" value={d.handleMax} onChange={(e) => set('handleMax', e.target.value)} /></Field>
              </>
            )}
            <Field label="Folds?" htmlFor="eq-fold"><Select id="eq-fold" value={d.foldable} onChange={(e) => set('foldable', e.target.value)}><option value="">Unknown</option><option value="yes">Yes</option><option value="no">No</option></Select></Field>
            <Field label="Brakes checked?" htmlFor="eq-brakes" hint="Rollators with unchecked brakes are never matched."><Select id="eq-brakes" value={d.brakes} onChange={(e) => set('brakes', e.target.value)}><option value="">Not recorded</option><option value="yes">Yes, working</option><option value="no">No</option></Select></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={d.canDeliver} onChange={(e) => set('canDeliver', e.target.checked)} /> Organization can deliver this item</label>
          </div>
        </details>
      </form>
    </Dialog>
  );
}
