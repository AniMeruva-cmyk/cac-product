import { describe, expect, it } from 'vitest';
import { toCsv } from '@/lib/export';

describe('CSV export', () => {
  it('quotes separators and neutralizes spreadsheet formulas', () => {
    const csv = toCsv([{ a: 'plain', b: 'has, comma', c: '=HYPERLINK("x")', d: 'line\nbreak', e: null }]);
    expect(csv).toBe('a,b,c,d,e\r\nplain,"has, comma","\'=HYPERLINK(""x"")","line\nbreak",');
  });
  it('empty input gives empty output', () => expect(toCsv([])).toBe(''));
});
