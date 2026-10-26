import { describe, expect, it } from 'vitest';
import { en, es } from '@/lib/i18n/dict';

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
// Words that are the same in both languages, or brand/technical names.
const SAME_OK = new Set(['MobilityRelay', 'No', 'Error', 'Total']);

describe('translations', () => {
  it('every English string has a non-empty Spanish string', () => {
    for (const k of Object.keys(en) as (keyof typeof en)[]) {
      expect(es[k], k).toBeTruthy();
      expect(es[k]!.trim().length, k).toBeGreaterThan(0);
    }
  });

  it('placeholders match exactly, so no value is lost when switching language', () => {
    for (const k of Object.keys(en) as (keyof typeof en)[]) expect(placeholders(es[k]), k).toEqual(placeholders(en[k]));
  });

  it('no sentence was left untranslated (identical Spanish and English)', () => {
    const same = (Object.keys(en) as (keyof typeof en)[]).filter((k) => en[k] === es[k] && en[k].length > 12 && !SAME_OK.has(en[k]));
    expect(same).toEqual([]);
  });
});
