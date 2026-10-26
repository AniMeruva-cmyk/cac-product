import { describe, expect, it } from 'vitest';
import { safeNext } from '@/lib/safe-next';

describe('safeNext (open-redirect protection)', () => {
  it('allows same-site paths', () => {
    expect(safeNext('/account/requests')).toBe('/account/requests');
    expect(safeNext('/find?type=Walker')).toBe('/find?type=Walker');
  });
  it('rejects absolute, protocol-relative, backslash and script targets', () => {
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', '\\\\evil', 'javascript:alert(1)', '', null, undefined]) expect(safeNext(bad as string)).toBe('/account');
  });
});
