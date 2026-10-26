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
}
const blank: Draft = { type: 'Manual wheelchair', description: '', condition: 'Good', weightCapacity: '300', seatWidth: '18', region: 'Charlotte', lat: '', lng: '', notes: '' };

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
      </form>
    </Dialog>
  );
}
