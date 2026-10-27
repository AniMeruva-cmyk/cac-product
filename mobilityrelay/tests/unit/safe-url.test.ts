import { describe, expect, it } from 'vitest';
import { safeHttpUrl } from '@/lib/safe-url';

describe('safeHttpUrl', () => {
  it('allows absolute http(s) addresses only', () => {
    expect(safeHttpUrl('https://loancloset.example.org/about')).toBe('https://loancloset.example.org/about');
    expect(safeHttpUrl(' http://example.org ')).toBe('http://example.org/');
    for (const bad of ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', ' javascript:alert(1)', 'data:text/html,<script>x</script>', 'vbscript:x', '/relative', '//evil.example', 'example.org', '', null, undefined])
      expect(safeHttpUrl(bad as string)).toBeNull();
  });
});
