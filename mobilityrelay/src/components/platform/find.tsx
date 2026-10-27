'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { NotConfigured } from '@/components/auth-gate';
import { Button, Checkbox, Field, Input, Segmented, Select, Skeleton } from '@/components/ui/primitives';
import { ListingCard } from '@/components/platform/listing-card';
import { MapView } from '@/components/platform/map-view';
import { mySaved, searchListings, type Listing, type ListingFilters } from '@/lib/platform/api';
import { getPublicClient, useSession } from '@/lib/supabase/client';
import { getSupabaseConfig } from '@/lib/supabase/config';
import { useT, useTf } from '@/lib/i18n';
import type { MessageKey } from '@/lib/i18n/dict';
import { AlertTriangle } from 'lucide-react';
import { REGIONS, REGION_NAMES } from '@/lib/engine/geo';
import { EQUIPMENT_TYPES } from '@/lib/engine/types';
import { CONDITIONS } from '@/lib/domain/types';

const PAGE = 12;

/** Search state lives in the URL so results are shareable and survive reloads. */
// Anything in the URL is untrusted: unknown or out-of-range values are dropped
// rather than sent to the database (where they would surface as a confusing error).
const SORTS = ['recent', 'distance', 'available', 'capacity'] as const;
export function readParams(sp: URLSearchParams) {
  const n = (k: string, min: number, max: number) => {
    const v = sp.get(k);
    if (!v || !/^\d{1,4}$/.test(v)) return undefined;
    const x = Number(v);
    return x >= min && x <= max ? x : undefined;
  };
  const pick = <T extends string>(v: string | null, allowed: readonly T[]): T | '' => (v && (allowed as readonly string[]).includes(v) ? (v as T) : '');
  return {
    type: pick(sp.get('type'), EQUIPMENT_TYPES),
    near: sp.get('near') && REGIONS[sp.get('near')!] ? sp.get('near')! : '',
    radius: n('radius', 1, 200),
    minCapacity: n('cap', 40, 700),
    seatWidth: n('seat', 12, 30),
    minCondition: pick(sp.get('cond'), CONDITIONS),
    foldable: sp.get('fold') === '1',
    delivery: sp.get('deliver') === '1',
    q: (sp.get('q') ?? '').slice(0, 100),
    org: /^[0-9a-f-]{36}$/i.test(sp.get('org') ?? '') ? sp.get('org')! : '',
    sort: (pick(sp.get('sort'), SORTS) || 'recent') as ListingFilters['sort'],
    page: n('page', 1, 1000) ?? 1,
    view: sp.get('view') === 'map' ? 'map' : 'list',
  };
}
type P = ReturnType<typeof readParams>;

export function FindEquipment({ initialView = 'list' }: { initialView?: 'list' | 'map' }) {
  const configured = !!getSupabaseConfig();
  const t = useT();
  const tf = useTf();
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
  const [err, setErr] = useState<'offline' | 'timeout' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [nl, setNl] = useState('');
  const [nlNote, setNlNote] = useState<string | null>(null);
  const [nlBusy, setNlBusy] = useState(false);

  useEffect(() => {
    if (sb) return;
    getPublicClient()
      .then(setSb)
      .catch(() => setErr('offline'));
  }, [attempt, sb]);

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
    // A failed or hung request must never look like "0 items" or load forever.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, rej) => {
      timer = setTimeout(() => rej(new Error('timeout')), 15000);
    });
    Promise.race([searchListings(sb, {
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
    }), timeout])
      .then((r) => !off && setRows(r))
      .catch((e) => !off && setErr(e instanceof Error && e.message === 'timeout' ? 'timeout' : 'offline'))
      .finally(() => clearTimeout(timer));
    return () => {
      off = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sb, sp.toString(), attempt]);

  useEffect(() => {
    if (authed && session) mySaved(authed).then((s) => setSaved(new Set(s.map((x) => x.org_id + '|' + x.equipment_id)))).catch(() => undefined);
  }, [authed, session]);

  if (!configured) return <NotConfigured what="Equipment search" />;
  const total = rows?.[0]?.total_count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE));

  return (
    <div className="space-y-6">
      <section aria-labelledby="find-q" className="border-y border-line bg-surface px-4 py-6 sm:px-6">
        <h2 id="find-q" className="sr-only">{t('find.title')}</h2>
        <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <Field label={t('find.q.type')} htmlFor="f-t">
            <Select id="f-t" value={p.type} onChange={(e) => update({ type: e.target.value })}>
              <option value="">{t('find.any')}</option>
              {EQUIPMENT_TYPES.map((x) => <option key={x} value={x}>{t(('eq.' + x) as MessageKey)}</option>)}
            </Select>
          </Field>
          <Field label={t('find.q.area')} htmlFor="f-n" hint={t('find.area.hint')}>
            <Select id="f-n" value={p.near} onChange={(e) => update({ near: e.target.value })}>
              <option value="">{t('find.anywhere')}</option>
              {REGION_NAMES.map((r) => <option key={r}>{r}</option>)}
            </Select>
          </Field>
          <div className="pb-1">
            <Checkbox label={t('find.q.delivery')} checked={p.delivery} onChange={(v) => update({ delivery: v })} />
          </div>
        </div>
        <details className="mt-5 border-t border-line" open={!!(p.q || p.minCapacity || p.seatWidth || p.minCondition || p.foldable || p.radius)}>
          <summary className="flex min-h-12 cursor-pointer items-center text-base font-bold text-accent">{t('find.more')}</summary>
          <div className="grid gap-4 pb-2 pt-2 md:grid-cols-2">
            {center && (
              <Field label={t('find.radius')} htmlFor="f-r">
                <Select id="f-r" value={p.radius ?? ''} onChange={(e) => update({ radius: e.target.value })}>
                  <option value="">{t('find.radius.any')}</option>
                  {[5, 10, 25, 50].map((m) => <option key={m} value={m}>{m}</option>)}
                </Select>
              </Field>
            )}
            <Field label={t('find.capacity')} htmlFor="f-c" optional>
              <Input id="f-c" type="number" inputMode="numeric" defaultValue={p.minCapacity ?? ''} key={'c' + p.minCapacity} onBlur={(e) => update({ minCapacity: e.target.value })} />
            </Field>
            <Field label={t('find.seat')} htmlFor="f-s" optional hint={t('find.seat.hint')}>
              <Input id="f-s" type="number" inputMode="numeric" defaultValue={p.seatWidth ?? ''} key={'s' + p.seatWidth} onBlur={(e) => update({ seatWidth: e.target.value })} />
            </Field>
            <Field label={t('find.condition')} htmlFor="f-cond" optional>
              <Select id="f-cond" value={p.minCondition} onChange={(e) => update({ minCondition: e.target.value })}>
                <option value="">{t('find.condition.any')}</option><option value="Like new">{t('cond.Like new')}</option><option value="Good">{t('find.condition.good')}</option><option value="Fair">{t('find.condition.fair')}</option>
              </Select>
            </Field>
            <Field label={t('find.word')} htmlFor="f-q" optional>
              <Input id="f-q" defaultValue={p.q} key={p.q} onBlur={(e) => e.target.value !== p.q && update({ q: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && update({ q: (e.target as HTMLInputElement).value })} />
            </Field>
            <div className="flex items-end"><Checkbox label={t('find.fold')} checked={p.foldable} onChange={(v) => update({ foldable: v })} /></div>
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
              if (!r.ok) throw new Error(j.error ?? t('find.describe.error'));
              const f = j.filters as { type?: string; region?: string; radius?: number; minCapacity?: number; seatWidth?: number; foldable?: boolean; delivery?: boolean };
              update({ type: f.type, near: f.region, radius: f.radius, minCapacity: f.minCapacity, seatWidth: f.seatWidth, foldable: f.foldable, delivery: f.delivery, q: undefined });
              const n = Object.keys(f).length;
              setNlNote(n ? tf('find.describe.applied', { n }) : t('find.describe.none'));
            } catch (e2) {
              setNlNote(e2 instanceof Error ? e2.message : t('find.describe.error'));
            }
            setNlBusy(false);
          }}
        >
          <Field label={t('find.describe')} htmlFor="nl" hint={t('find.describe.hint')}>
            <Input id="nl" value={nl} maxLength={300} onChange={(e) => setNl(e.target.value)} />
          </Field>
          <Button type="submit" loading={nlBusy}><Sparkles className="h-5 w-5" aria-hidden /> {t('find.describe.button')}</Button>
          {nlNote && <p role="status" className="text-sm text-ink-2">{nlNote}</p>}
        </form>
            </div>
            <Link href={path} className="link inline-flex min-h-12 items-center">{t('find.clear')}</Link>
          </div>
        </details>
      </section>

      <section aria-label="Results" className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <p role="status" aria-live="polite" className="text-xl font-bold text-ink">{err ? t('find.count.error') : rows ? (total === 1 ? t('find.count.one') : tf('find.count.many', { n: total })) : t('find.searching')}</p>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <label htmlFor="f-sort" className="text-base text-ink-2">{t('find.sort')}</label>
            <Select id="f-sort" className="w-auto" value={p.sort} onChange={(e) => update({ sort: e.target.value })}>
              <option value="recent">{t('find.sort.recent')}</option>
              <option value="distance" disabled={!center}>{center ? t('find.sort.distance') : t('find.sort.distance.disabled')}</option>
              <option value="capacity">{t('find.sort.capacity')}</option>
            </Select>
            <Segmented label={t('find.view')} value={p.view as 'list' | 'map'} onChange={(v) => update({ view: v })} options={[{ value: 'list', label: t('find.view.list') }, { value: 'map', label: t('find.view.map') }]} />
          </div>
        </div>
        {err && (
          <div role="alert" className="border-l-4 border-danger bg-danger-soft/40 px-5 py-4">
            <p className="flex items-center gap-2 text-lg font-bold text-ink"><AlertTriangle className="h-5 w-5 text-danger" aria-hidden />{t('state.offline.title')}</p>
            <p className="mt-1 max-w-2xl text-base text-ink">{err === 'timeout' ? t('state.timeout.body') : t('state.offline.body')}</p>
            <Button variant="primary" className="mt-3" onClick={() => { setErr(null); setRows(null); setAttempt((a) => a + 1); }}>{t('state.retry')}</Button>
          </div>
        )}
        {!rows && !err && <div aria-hidden className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-72" />)}</div>}
        {rows && !rows.length && !err && (
          <div className="border-y border-line py-8">
            <p className="text-xl font-bold text-ink">{t('find.empty.title')}</p>
            <p className="mt-2 max-w-2xl text-lg text-ink-2">{t('find.empty.body')}</p>
            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link href="/account/requests/new" className="btn-primary">{t('find.empty.action')}</Link>
              {sp.toString() && <Link href={path} className="link inline-flex min-h-12 items-center text-lg">{t('find.empty.clear')}</Link>}
            </div>
          </div>
        )}
        {rows && rows.length > 0 && p.view === 'map' && (
          <>
            <MapView
              className="h-[480px]"
              label={t('find.map.label')}
              center={center ? [center.lng, center.lat] : undefined}
              radiusMiles={p.radius}
              zoom={center ? 10 : 8}
              points={[
                ...(center ? [{ id: 'you', lat: center.lat, lng: center.lng, label: `Search centre: ${p.near}`, kind: 'you' as const }] : []),
                ...rows.map((l) => ({ id: l.org_id + l.id, lat: l.approx_lat, lng: l.approx_lng, label: `${l.type} · ${l.org_name}`, detail: `${l.region} · approximate location`, kind: 'item' as const })),
              ]}
            />
            <p className="mt-2 text-base text-ink-2">{t('find.map.note')}</p>
            <ul className="mt-4 divide-y divide-line border-y border-line text-base">
              {rows.map((l) => <li key={l.org_id + l.id} className="py-3"><b>{t(('eq.' + l.type) as MessageKey)}</b> · {l.region}{l.distance_miles != null ? ` · ${tf('listing.about', { n: Math.round(l.distance_miles) })}` : ''} · {l.org_name}</li>)}
            </ul>
          </>
        )}
        {rows && rows.length > 0 && p.view === 'list' && (
          <>
            <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
              {rows.map((l) => {
                const k = l.org_id + '|' + l.id;
                return <ListingCard key={k} l={l} sb={session ? authed : null} saved={saved.has(k)} onSavedChange={(v) => setSaved((s) => { const n = new Set(s); if (v) n.add(k); else n.delete(k); return n; })} />;
              })}
            </div>
            {pages > 1 && (
              <nav aria-label={t('find.pages')} className="mt-8 flex items-center justify-center gap-3">
                <Button disabled={p.page <= 1} onClick={() => update({ page: p.page - 1 })}>{t('find.prev')}</Button>
                <span className="text-base text-ink-2">{tf('find.page', { p: p.page, n: pages })}</span>
                <Button disabled={p.page >= pages} onClick={() => update({ page: p.page + 1 })}>{t('find.next')}</Button>
              </nav>
            )}
          </>
        )}
      </section>
    </div>
  );
}

