import type { EquipmentType } from '@/lib/engine/types';
import type { ChecklistKey, InspectionChecklist } from './types';

export interface ChecklistItem {
  key: ChecklistKey;
  label: string;
  help: string;
  /** Whether "does not apply" is an acceptable answer for this type. */
  allowNa: boolean;
}

const HAS_WHEELS: ReadonlySet<EquipmentType> = new Set(['Manual wheelchair', 'Transport chair', 'Rollator', 'Knee scooter', 'Walker']);
const HAS_BRAKES: ReadonlySet<EquipmentType> = new Set(['Manual wheelchair', 'Transport chair', 'Rollator', 'Knee scooter']);

/**
 * Type-specific inspection checklist. Items that are safety-critical for a type
 * (for example brakes on a rollator) cannot be answered "does not apply".
 */
export function checklistFor(type: EquipmentType): ChecklistItem[] {
  const items: ChecklistItem[] = [
    { key: 'frame', label: 'Frame and joints are intact', help: 'No cracks, bends or loose joints.', allowNa: false },
  ];
  if (HAS_WHEELS.has(type))
    items.push({ key: 'wheels', label: 'Wheels and tires are in good condition', help: 'Roll smoothly; no flat or split tires. Choose “does not apply” for walkers without wheels.', allowNa: type === 'Walker' });
  if (HAS_BRAKES.has(type))
    items.push({ key: 'brakes', label: 'Brakes or wheel locks hold firmly', help: 'Test each brake with weight applied.', allowNa: false });
  items.push(
    { key: 'folding', label: 'Folding mechanism locks securely', help: 'Choose “does not apply” if the item does not fold.', allowNa: true },
    { key: 'parts', label: 'No missing or damaged parts', help: 'Footrests, armrests, tips, handgrips, seat.', allowNa: false },
    { key: 'cleaned', label: 'Cleaned and sanitized', help: 'Following your organization’s procedure.', allowNa: false },
    { key: 'capacityLabel', label: 'Weight capacity confirmed', help: 'From the manufacturer’s label or manual. Do not guess.', allowNa: false },
  );
  return items;
}

export type ChecklistVerdict = { complete: boolean; allPass: boolean; failed: ChecklistKey[]; missing: ChecklistKey[] };

export function evaluateChecklist(type: EquipmentType, c: InspectionChecklist | undefined): ChecklistVerdict {
  const items = checklistFor(type);
  const missing: ChecklistKey[] = [];
  const failed: ChecklistKey[] = [];
  for (const it of items) {
    const v = c?.[it.key];
    if (!v) missing.push(it.key);
    else if (v === 'fail' || (v === 'na' && !it.allowNa)) failed.push(it.key);
  }
  return { complete: missing.length === 0, allPass: missing.length === 0 && failed.length === 0, failed, missing };
}

export const checklistHasBrakes = (type: EquipmentType) => HAS_BRAKES.has(type);
