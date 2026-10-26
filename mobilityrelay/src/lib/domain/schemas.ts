import { z } from 'zod';
import { REGIONS } from '@/lib/engine/geo';
import { EQUIPMENT_TYPES, isSeated } from '@/lib/engine/types';
import { CONDITIONS } from './types';

/**
 * Input validation for every write. The same schemas are used by the demo
 * store and the Supabase store, and the database repeats the important rules
 * as CHECK constraints (see supabase/migrations).
 */

const region = z.string().refine((r) => r in REGIONS, { message: 'Choose a region from the list' });
const geo = z
  .object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
  .nullable()
  .default(null);
const text = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters`);

export const equipmentInput = z
  .object({
    type: z.enum(EQUIPMENT_TYPES),
    description: text(200).min(3, 'Add a short description'),
    condition: z.enum(CONDITIONS),
    weightCapacity: z.number({ invalid_type_error: 'Enter a number' }).int().min(100, 'At least 100 lb').max(700, 'At most 700 lb'),
    seatWidth: z.number().int().min(12).max(30).nullable(),
    region,
    location: geo,
    notes: text(500).default(''),
    receivedAt: z.string().datetime().optional(),
  })
  .superRefine((v, ctx) => {
    if (isSeated(v.type) && v.seatWidth == null) ctx.addIssue({ code: 'custom', path: ['seatWidth'], message: 'Seat width is required for wheelchairs and transport chairs' });
    if (!isSeated(v.type) && v.seatWidth != null) ctx.addIssue({ code: 'custom', path: ['seatWidth'], message: 'Seat width applies only to seated equipment' });
  });
export type EquipmentInput = z.input<typeof equipmentInput>;

/** Pseudonyms: initials or a short code. Rejects anything that looks like a full name, email or phone number. */
export const pseudonym = z
  .string()
  .trim()
  .min(1, 'Enter initials or a pseudonym')
  .max(12, 'Use initials or a short pseudonym (max 12 characters)')
  .refine((s) => !/[@]/.test(s) && !/\d{3,}/.test(s), { message: 'Do not enter emails or phone numbers' })
  .refine((s) => !/^[A-Za-z]{2,}\s+[A-Za-z]{2,}$/.test(s), { message: 'Looks like a full name. Use initials such as "J.M." instead' });

export const requestInput = z
  .object({
    pseudonym,
    acceptedTypes: z.array(z.enum(EQUIPMENT_TYPES)).min(1, 'Choose at least one acceptable equipment type').max(EQUIPMENT_TYPES.length),
    weightRequirement: z.number({ invalid_type_error: 'Enter a number' }).int().min(40, 'At least 40 lb').max(700, 'At most 700 lb'),
    seatWidth: z.number().int().min(12).max(30).nullable(),
    urgency: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    region,
    notes: text(300).default(''),
    verified: z.boolean().default(false),
    submittedAt: z.string().datetime().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.acceptedTypes.some(isSeated) && v.seatWidth == null) ctx.addIssue({ code: 'custom', path: ['seatWidth'], message: 'Seat width is required when a wheelchair type is accepted' });
    if (/(diagnos|surgery|cancer|stroke|dementia|diabetes|hiv|ssn|social security)/i.test(v.notes))
      ctx.addIssue({ code: 'custom', path: ['notes'], message: 'Do not record diagnoses or medical details. Keep notes logistical.' });
  });
export type RequestInput = z.input<typeof requestInput>;

export const reasonInput = text(300).min(3, 'Give a short reason');
export const reservationInput = z.object({
  days: z.number().int().min(1).max(30),
  pickupNote: text(200).default(''),
});

export function formatZodError(e: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of e.issues) {
    const k = issue.path.join('.') || '_';
    if (!out[k]) out[k] = issue.message;
  }
  return out;
}
