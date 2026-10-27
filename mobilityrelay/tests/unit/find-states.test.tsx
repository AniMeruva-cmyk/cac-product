// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const search = vi.fn();
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(''),
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => '/find',
}));
vi.mock('@/lib/supabase/config', () => ({ getSupabaseConfig: () => ({ url: 'https://x.supabase.co', anonKey: 'k' }) }));
vi.mock('@/lib/supabase/client', () => ({
  getClient: async () => ({}),
  getPublicClient: async () => ({}),
  useSession: () => ({ session: null, sb: null }),
  signPhotos: async () => ({}),
}));
vi.mock('@/lib/platform/api', () => ({ searchListings: (...a: unknown[]) => search(...a), mySaved: async () => [] }));
vi.mock('@/components/platform/map-view', () => ({ MapView: () => null }));

import { FindEquipment } from '@/components/platform/find';

beforeEach(() => search.mockReset());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

describe('equipment search states', () => {
  it('a network failure shows a connection error with a retry button, never "0 items"', async () => {
    search.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    render(<FindEquipment />);
    await flush();
    await flush();
    expect(screen.getByRole('alert').textContent).toMatch(/could not reach the equipment list/i);
    expect(screen.queryByText(/0 items available/)).toBeNull();
    expect(screen.getByRole('status').textContent).toMatch(/did not load/i);
    search.mockResolvedValueOnce([]);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await flush();
    await flush();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('Nothing matches right now')).toBeTruthy();
    expect(search).toHaveBeenCalledTimes(2);
  });

  it('a request that never answers times out into the same error state', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    search.mockReturnValueOnce(new Promise(() => undefined));
    render(<FindEquipment />);
    await flush();
    expect(screen.getByRole('status').textContent).toMatch(/Searching/);
    await act(async () => { vi.advanceTimersByTime(15500); });
    await flush();
    expect(screen.getByRole('alert').textContent).toMatch(/taking longer than expected/i);
  });

  it('an empty result is reported as empty, with a way to ask for equipment', async () => {
    search.mockResolvedValueOnce([]);
    render(<FindEquipment />);
    await flush();
    await flush();
    expect(screen.getByRole('status').textContent).toMatch(/^0 items available$/);
    expect(screen.getByRole('link', { name: 'Ask an organization for equipment' }).getAttribute('href')).toBe('/account/requests/new');
  });
});

describe('search URL parameters are untrusted', () => {
  it('drops unknown or out-of-range values instead of sending them to the database', async () => {
    const { readParams } = await import('@/components/platform/find');
    const p = readParams(new URLSearchParams('type=<script>&near=Atlantis&radius=-5&cap=99999&seat=abc&cond=Mint&sort=drop table&page=999999&org=x&q=' + 'a'.repeat(500)));
    expect(p).toMatchObject({ type: '', near: '', radius: undefined, minCapacity: undefined, seatWidth: undefined, minCondition: '', sort: 'recent', page: 1, org: '' });
    expect(p.q).toHaveLength(100);
    const ok = readParams(new URLSearchParams('type=Walker&near=Concord&radius=25&cap=300&cond=Good&sort=distance&page=2'));
    expect(ok).toMatchObject({ type: 'Walker', near: 'Concord', radius: 25, minCapacity: 300, minCondition: 'Good', sort: 'distance', page: 2 });
  });
});

