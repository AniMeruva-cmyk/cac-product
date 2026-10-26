/**
 * Deterministic text parsers used (a) when no AI key is configured and (b) to
 * validate AI output. They only extract facts that literally appear in the text.
 */
import { REGION_NAMES } from '@/lib/engine/geo';
import { EQUIPMENT_TYPES, type EquipmentType } from '@/lib/engine/types';

const TYPE_PATTERNS: [RegExp, EquipmentType][] = [
  [/transport\s*chair/i, 'Transport chair'],
  [/knee\s*(scooter|walker)/i, 'Knee scooter'],
  [/shower\s*(chair|bench|seat)|tub\s*transfer|bath\s*(chair|bench)/i, 'Shower chair'],
  [/rollator|walker with (a )?seat|four[- ]wheel(ed)? walker/i, 'Rollator'],
  [/walker|walking frame/i, 'Walker'],
  [/wheel\s*chair/i, 'Manual wheelchair'],
];
const BRANDS = ['Drive', 'Invacare', 'Medline', 'Hugo', 'Nova', 'Karman', 'Lumex', 'Carex', 'Everest & Jennings', 'Probasics', 'Vive', 'Roscoe', 'KneeRover', 'Sunrise'];

export function detectType(text: string): EquipmentType | undefined {
  for (const [re, t] of TYPE_PATTERNS) if (re.test(text)) return t;
  return undefined;
}

export interface ListingSuggestion {
  fields: Partial<{ type: EquipmentType; brand: string; condition: string; description: string; weightCapacity: string; seatWidth: string; seatDepth: string; foldable: 'yes' | 'no' }>;
  missing: string[];
  questions: string[];
}

export function parseListingText(raw: string): ListingSuggestion {
  const text = raw.slice(0, 600);
  const f: ListingSuggestion['fields'] = {};
  const type = detectType(text);
  if (type) f.type = type;
  const brand = BRANDS.find((b) => new RegExp(`\\b${b.replace(/[&]/g, '\\$&')}\\b`, 'i').test(text));
  if (brand) f.brand = brand;
  const cap = text.match(/(\d{3})\s*(?:lb|lbs|pounds|#)/i);
  if (cap && +cap[1]! >= 100 && +cap[1]! <= 700) f.weightCapacity = cap[1]!;
  const seat = text.match(/(\d{2})\s*(?:"|in(?:ch(?:es)?)?|”)\s*(?:wide\s*)?seat|seat(?:\s*width)?\s*(?:of\s*)?(\d{2})\s*(?:"|in|inch)/i);
  const sw = seat ? seat[1] ?? seat[2] : undefined;
  if (sw && +sw >= 12 && +sw <= 30) f.seatWidth = sw;
  const depth = text.match(/(\d{2})\s*(?:"|in(?:ch(?:es)?)?)\s*(?:deep|depth)/i);
  if (depth && +depth[1]! >= 10 && +depth[1]! <= 30) f.seatDepth = depth[1]!;
  if (/\b(does\s*n[o']?t|doesn't|non[- ]?)\s*fold/i.test(text)) f.foldable = 'no';
  else if (/\bfold(s|ing|able)?\b/i.test(text)) f.foldable = 'yes';
  if (/\b(like new|barely used|unused|brand new|new in box)\b/i.test(text)) f.condition = 'Like new';
  else if (/\b(good condition|works well|good shape)\b/i.test(text)) f.condition = 'Good';
  else if (/\b(fair|some wear|worn|scratches|scuffed)\b/i.test(text)) f.condition = 'Fair';
  f.description = text.trim().replace(/\s+/g, ' ').slice(0, 200);
  const missing: string[] = [];
  if (!f.type) missing.push('equipment type');
  if (!f.weightCapacity) missing.push('weight capacity');
  if ((f.type === 'Manual wheelchair' || f.type === 'Transport chair') && !f.seatWidth) missing.push('seat width');
  if (!f.condition) missing.push('condition');
  const questions: string[] = [];
  if (missing.includes('weight capacity')) questions.push('What is the weight capacity printed on the label (often under the seat or on the frame)?');
  if (missing.includes('seat width')) questions.push('How wide is the seat between the armrests, in inches?');
  return { fields: f, missing, questions };
}

export interface SearchFilters {
  type?: EquipmentType;
  region?: string;
  radius?: number;
  minCapacity?: number;
  seatWidth?: number;
  foldable?: boolean;
  delivery?: boolean;
  q?: string;
}

export function parseSearchText(raw: string): SearchFilters {
  const text = raw.slice(0, 300);
  const f: SearchFilters = {};
  const t = detectType(text);
  if (t) f.type = t;
  const region = REGION_NAMES.find((r) => new RegExp(`\\b${r}\\b`, 'i').test(text));
  if (region) f.region = region;
  const radius = text.match(/within\s*(\d{1,3})\s*(?:mi|miles)/i);
  if (radius) f.radius = Math.min(200, +radius[1]!);
  const cap = text.match(/(\d{3})\s*(?:lb|lbs|pounds)/i);
  if (cap) f.minCapacity = Math.min(700, +cap[1]!);
  const seat = text.match(/(\d{2})\s*(?:"|in(?:ch(?:es)?)?)\s*(?:wide\s*)?seat/i);
  if (seat) f.seatWidth = +seat[1]!;
  if (/\bfold(s|ing|able)?\b/i.test(text)) f.foldable = true;
  if (/\bdeliver(y|ed)?\b/i.test(text)) f.delivery = true;
  return f;
}

export const KNOWN_TYPES = EQUIPMENT_TYPES;
