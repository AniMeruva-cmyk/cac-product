'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { NotConfigured } from '@/components/auth-gate';
import { Button, Card, Checkbox, EmptyState, Field, Input, Segmented, Select, Skeleton } from '@/components/ui/primitives';
import { ListingCard } from '@/components/platform/listing-card';
import { MapView } from '@/components/platform/map-view';
import { mySaved, searchListings, type Listing, type ListingFilters } from '@/lib/platform/api';
import { getClient, useSession } from '@/lib/supabase/client';
import { getSupabaseConfig } from '@/lib/supabase/config';
import { useT } from '@/lib/i18n';
import { REGIONS, REGION_NAMES } from '@/lib/engine/geo';
import { EQUIPMENT_TYPES } from '@/lib/engine/types';

const PAGE = 12;

/** Search state lives in the URL so results are shareable and survive reloads. */
function readParams(sp: URLSearchParams) {
  const n = (k: string) => (sp.get(k) && !Number.isNaN(Number(sp.get(k))) ? Number(sp.get(k)) : undefined);
  return {
    type: sp.get('type') ?? '',
    near: sp.get('near') ?? '',
    radius: n('radius'),
    minCapacity: n('cap'),
    seatWidth: n('seat'),
    minCondition: sp.get('cond') ?? '',
    foldable: sp.get('fold') === '1',
    delivery: sp.get('deliver') === '1',
    q: sp.get('q') ?? '',
    org: sp.get('org') ?? '',
    sort: (sp.get('sort') as ListingFilters['sort']) ?? 'recent',
    page: Math.max(1, n('page') ?? 1),
    view: sp.get('view') === 'map' ? 'map' : 'list',
  };
}
type P = ReturnType<typeof readParams>;

export function FindEquipment({ initialView = 'list' }: { initialView?: 'list' | 'map' }) {
  const configured = !!getSupabaseConfig();
  const t = useT();
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const p = useMemo(() => {
    const r = readParams(new URLSearchParams(sp.toString()));
    if (!sp.get('view')) r.view = initialView;
    return r;
  }, [sp, initialView]);
  const { session, sb: authed } = useSession();
  const [sb, setSb] = useState<SupabaseClient | null>(null);
  const [rows, setRows] = useState<Listing[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [nl, setNl] = useState('');
  const [nlNote, setNlNote] = useState<string | null>(null);
  const [nlBusy, setNlBusy] = useState(false);

  useEffect(() => {
    getClient().then(setSb);
  }, []);

  const update = useCallback(
    (patch: Partial<Record<keyof P, string | number | boolean | undefined>>) => {
      const next = new URLSearchParams(sp.toString());
      const map: Record<string, string> = { minCapacity: 'cap', seatWidth: 'seat', minCondition: 'cond', foldable: 'fold', delivery: 'deliver' };
      for (const [k, v] of Object.entries(patch)) {
        const key = map[k] ?? k;
        if (v === undefined || v === '' || v === false) next.delete(key);
        else next.set(key, v === true ? '1' : String(v));
      }
      if (!('page' in patch)) next.delete('page');
      router.replace(`${path}?${next.toString()}`, { scroll: false });
    },
    [sp, router, path],
  );

  const center = p.near && REGIONS[p.near] ? REGIONS[p.near]! : null;
  useEffect(() => {
    if (!sb) return;
    let off = false;
    setRows(null);
    setErr(null);
    searchListings(sb, {
      type: p.type || undefined,
      lat: center?.lat,
      lng: center?.lng,
      radius: center ? p.radius : undefined,
      minCapacity: p.minCapacity,
      seatWidth: p.seatWidth,
      minCondition: p.minCondition || undefined,
      foldable: p.foldable || undefined,
      delivery: p.delivery || undefined,
      q: p.q || undefined,
      org: /^[0-9a-f-]{36}$/i.test(p.org) ? p.org : undefined,
      sort: p.sort === 'distance' && !center ? 'recent' : p.sort,
      limit: p.view === 'map' ? 200 : PAGE,
      offset: p.view === 'map' ? 0 : (p.page - 1) * PAGE,
    })
      .then((r) => !off && setRows(r))
      .catch((e) => !off && setErr(e instanceof Error ? e.message : 'Search failed'));
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sb, sp.toString()]);

  useEffect(() => {
    if (authed && session) mySaved(authed).then((s) => setSaved(new Set(s.map((x) => x.org_id + '|' + x.equipment_id)))).catch(() => undefined);
  }, [authed, session]);

  if (!configured) return <NotConfigured what="Equipment search" />;
  const total = rows?.[0]?.total_count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE));

  return (
    <div className="space-y-6">
      <section aria-labelledby="find-q" className="rounded-md border border-line bg-surface p-4 sm:p-5">
        <h2 id="find-q" className="sr-only">Search</h2>
        <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <Field label={t('find.q.type')} htmlFor="f-t">
            <Select id="f-t" value={p.type} onChange={(e) => update({ type: e.target.value })}>
              <option value="">{t('find.any')}</option>
              {EQUIPMENT_TYPES.map((x) => <option key={x}>{x}</option>)}
            </Select>
          </Field>
          <Field label={t('find.q.area')} htmlFor="f-n" hint="Town only. Your location is never sent.">
            <Select id="f-n" value={p.near} onChange={(e) => update({ near: e.target.value })}>
              <option value="">{t('find.anywhere')}</option>
              {REGION_NAMES.map((r) => <option key={r}>{r}</option>)}
            </Select>
          </Field>
          <div className="pb-1">
            <Checkbox label={t('find.q.delivery')} checked={p.delivery} onChange={(v) => update({ delivery: v })} />
          </div>
        </div>
        <details className="mt-4 rounded-md border border-line" open={!!(p.q || p.minCapacity || p.seatWidth || p.minCondition || p.foldable || p.radius)}>
          <summary className="flex min-h-12 cursor-pointer items-center px-4 text-base font-bold text-ink">{t('find.more')}</summary>
          <div className="grid gap-4 border-t border-line p-4 md:grid-cols-2">
            {center && (
              <Field label="Within (miles)" htmlFor="f-r">
                <Select id="f-r" value={p.radius ?? ''} onChange={(e) => update({ radius: e.target.value })}>
                  <option value="">Any distance</option>
                  {[5, 10, 25, 50].map((m) => <option key={m} value={m}>{m}</option>)}
                </Select>
              </Field>
            )}
            <Field label="Must hold at least (pounds)" htmlFor="f-c" optional>
              <Input id="f-c" type="number" inputMode="numeric" defaultValue={p.minCapacity ?? ''} key={'c' + p.minCapacity} onBlur={(e) => update({ minCapacity: e.target.value })} />
            </Field>
            <Field label="Seat width (inches)" htmlFor="f-s" optional hint="Wheelchairs only. Measure across the seat, side to side. Matched within 1 inch.">
              <Input id="f-s" type="number" inputMode="numeric" defaultValue={p.seatWidth ?? ''} key={'s' + p.seatWidth} onBlur={(e) => update({ seatWidth: e.target.value })} />
            </Field>
            <Field label="Condition" htmlFor="f-cond" optional>
              <Select id="f-cond" value={p.minCondition} onChange={(e) => update({ minCondition: e.target.value })}>
                <option value="">Any</option><option>Like new</option><option value="Good">Good or better</option><option value="Fair">Fair or better</option>
              </Select>
            </Field>
            <Field label="Word to search for" htmlFor="f-q" optional>
              <Input id="f-q" defaultValue={p.q} key={p.q} onBlur={(e) => e.target.value !== p.q && update({ q: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && update({ q: (e.target as HTMLInputElement).value })} />
            </Field>
            <div className="flex items-end"><Checkbox label="Must fold" checked={p.foldable} onChange={(v) => update({ foldable: v })} /></div>
            <div className="md:col-span-2 border-t border-line pt-4">
              <form
          className="space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (nl.trim().length < 3) return;
            setNlBusy(true);
            setNlNote(null);
            try {
              const r = await fetch('/api/ai/search', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: nl }) });
              const j = await r.json();
              if (!r.ok) throw new Error(j.error ?? 'Could not interpret that');
              const f = j.filters as { type?: string; region?: string; radius?: number; minCapacity?: number; seatWidth?: number; foldable?: boolean; delivery?: boolean };
              update({ type: f.type, near: f.region, radius: f.radius, minCapacity: f.minCapacity, seatWidth: f.seatWidth, foldable: f.foldable, delivery: f.delivery, q: undefined });
              const n = Object.keys(f).length;
              setNlNote(n ? `Applied ${n} filter${n > 1 ? 's' : ''} (${j.source === 'claude' ? 'interpreted by Claude' : 'keyword matching'}). Check them below.` : 'No filters recognized. Try naming the equipment type and town.');
            } catch (e2) {
              setNlNote(e2 instanceof Error ? e2.message : 'Could not interpret that');
            }
            setNlBusy(false);
          }}
        >
          <Field label="Describe what you need" htmlFor="nl" hint="For example: “folding walker near Gastonia that can be delivered”.">
            <Input id="nl" value={nl} maxLength={300} onChange={(e) => setNl(e.target.value)} />
          </Field>
          <Button type="submit" loading={nlBusy}><Sparkles className="h-5 w-5" aria-hidden /> Set filters from my description</Button>
          {nlNote && <p role="status" className="text-sm text-ink-2">{nlNote}</p>}
        </form>
            </div>
            <Link href={path} className="link inline-flex min-h-11 items-center">Clear all filters</Link>
          </div>
        </details>
      </section>

      <section aria-label="Results" className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <p role="status" aria-live="polite" className="text-lg font-bold text-ink">{rows ? `${total} ${total === 1 ? 'item' : 'items'} available` : 'Searching…'}</p>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <label htmlFor="f-sort" className="text-sm text-ink-2">Sort</label>
            <Select id="f-sort" className="w-auto" value={p.sort} onChange={(e) => update({ sort: e.target.value })}>
              <option value="recent">Newest</option>
              <option value="distance" disabled={!center}>Nearest{center ? '' : ' (choose a town)'}</option>
              <option value="capacity">Highest capacity</option>
            </Select>
            <Segmented label="View" size="sm" value={p.view as 'list' | 'map'} onChange={(v) => update({ view: v })} options={[{ value: 'list', label: 'List' }, { value: 'map', label: 'Map' }]} />
          </div>
        </div>
        {err && <p role="alert" className="text-danger">{err}</p>}
        {!rows && !err && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-72" />)}</div>}
        {rows && !rows.length && (
          <Card>
            <EmptyState title="Nothing matches right now" action={<Link href="/account/requests/new" className="font-medium text-accent hover:underline">Ask an organization instead</Link>}>
              Listings appear only after a verified organization inspects and approves an item, so this list can be short. You can still submit a request: organizations match requests as new equipment arrives.
            </EmptyState>
          </Card>
        )}
        {rows && rows.length > 0 && p.view === 'map' && (
          <>
            <MapView
              className="h-[480px]"
              label="Available equipment"
              center={center ? [center.lng, center.lat] : undefined}
              radiusMiles={p.radius}
              zoom={center ? 10 : 8}
              points={[
                ...(center ? [{ id: 'you', lat: center.lat, lng: center.lng, label: `Search centre: ${p.near}`, kind: 'you' as const }] : []),
                ...rows.map((l) => ({ id: l.org_id + l.id, lat: l.approx_lat, lng: l.approx_lng, label: `${l.type} · ${l.org_name}`, detail: `${l.region} · approximate location`, kind: 'item' as const })),
              ]}
            />
            <p className="mt-2 text-xs text-ink-3">Pins are approximate (rounded to about a mile) to protect donors and organizations.</p>
            <ul className="mt-4 divide-y divide-line rounded-md border border-line bg-surface text-sm">
              {rows.map((l) => <li key={l.org_id + l.id} className="px-4 py-2"><b>{l.type}</b> · {l.region}{l.distance_miles != null ? ` · about ${Math.round(l.distance_miles)} mi` : ''} · {l.org_name}</li>)}
            </ul>
          </>
        )}
        {rows && rows.length > 0 && p.view === 'list' && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {rows.map((l) => {
                const k = l.org_id + '|' + l.id;
                return <ListingCard key={k} l={l} sb={session ? authed : null} saved={saved.has(k)} onSavedChange={(v) => setSaved((s) => { const n = new Set(s); if (v) n.add(k); else n.delete(k); return n; })} />;
              })}
            </div>
            {pages > 1 && (
              <nav aria-label="Pages" className="mt-6 flex items-center justify-center gap-2">
                <Button size="sm" disabled={p.page <= 1} onClick={() => update({ page: p.page - 1 })}>Previous</Button>
                <span className="text-sm text-ink-2">Page {p.page} of {pages}</span>
                <Button size="sm" disabled={p.page >= pages} onClick={() => update({ page: p.page + 1 })}>Next</Button>
              </nav>
            )}
          </>
        )}
      </section>
    </div>
  );
}

