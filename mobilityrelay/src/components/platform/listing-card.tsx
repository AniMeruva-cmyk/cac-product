'use client';

import Link from 'next/link';
import { Bookmark, BookmarkCheck, MapPin, ShieldCheck, Truck } from 'lucide-react';
import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Button } from '@/components/ui/primitives';
import { useT, useTf } from '@/lib/i18n';
import type { MessageKey } from '@/lib/i18n/dict';
import { useToast } from '@/components/ui/toast';
import { rpc } from '@/lib/supabase/client';
import { usePhotoSrc } from '@/lib/use-photo';
import type { Listing } from '@/lib/platform/api';

/** One public listing. Location is approximate (about a mile) by design. */
export function ListingCard({ l, sb, saved, onSavedChange }: { l: Listing; sb: SupabaseClient | null; saved?: boolean; onSavedChange?: (v: boolean) => void }) {
  const toast = useToast();
  const t = useT();
  const tf = useTf();
  const [busy, setBusy] = useState(false);
  const photo = usePhotoSrc(l.photo_paths[0]);
  const typeName = t(('eq.' + l.type) as MessageKey);
  const specs = [
    tf('listing.supports', { n: l.weight_capacity }),
    l.seat_width ? tf('listing.seat', { n: l.seat_width }) : null,
    l.seat_depth ? tf('listing.depth', { n: l.seat_depth }) : null,
    l.overall_width ? tf('listing.width', { n: l.overall_width }) : null,
    l.handle_height_min && l.handle_height_max ? tf('listing.handles', { a: l.handle_height_min, b: l.handle_height_max }) : null,
    l.foldable ? t('listing.folds') : null,
  ].filter(Boolean);
  return (
    <article className="flex flex-col border-t-2 border-ink/70 pt-4" aria-labelledby={`l-${l.org_id}-${l.id}`}>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt={tf('listing.photo.alt', { type: typeName.toLowerCase() })} className="aspect-[4/3] w-full rounded object-cover" loading="lazy" />
      ) : (
        <div className="flex aspect-[4/3] items-center justify-center rounded bg-sunken text-base text-ink-2">{t('listing.nophoto')}</div>
      )}
      <div className="flex flex-1 flex-col pt-4">
        <h3 id={`l-${l.org_id}-${l.id}`} className="text-xl font-bold text-ink">
          {typeName}
          {l.brand ? <span className="font-normal text-ink-2"> · {l.brand}</span> : null}
        </h3>
        <p className="mt-1 inline-flex items-center gap-1.5 text-base font-medium text-accent">
          <ShieldCheck className="h-5 w-5" aria-hidden />
          {t('listing.inspected')}
        </p>
        <p className="mt-2 text-base text-ink">{specs.join(' · ')} · {t(('cond.' + l.condition) as MessageKey)}</p>
        {l.description && <p className="mt-1 line-clamp-2 text-base text-ink-2">{l.description}</p>}
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-base text-ink-2">
          <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4" aria-hidden />{l.region}{l.distance_miles != null ? ` · ${tf('listing.about', { n: Math.round(l.distance_miles) })}` : ''}</span>
          {l.can_deliver && <span className="inline-flex items-center gap-1.5"><Truck className="h-4 w-4" aria-hidden />{t('listing.delivery')}</span>}
        </p>
        <p className="mt-1 text-base text-ink-2">{tf('listing.heldby', { org: l.org_name })} · <span className="font-mono text-sm">{l.id}</span></p>
        <div className="mt-auto flex flex-wrap gap-2 pt-4">
          <Link href={`/account/requests/new?type=${encodeURIComponent(l.type)}`} className="btn-primary">{tf('listing.request', { type: typeName.toLowerCase() })}</Link>
          {sb && (
            <Button
              size="lg"
              loading={busy}
              aria-pressed={!!saved}
              onClick={async () => {
                setBusy(true);
                try {
                  const v = await rpc<boolean>(sb, 'mr_toggle_saved', { p_org: l.org_id, p_equipment: l.id });
                  onSavedChange?.(v);
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : 'Could not save');
                }
                setBusy(false);
              }}
            >
              {saved ? <BookmarkCheck className="h-5 w-5" aria-hidden /> : <Bookmark className="h-5 w-5" aria-hidden />}
              {saved ? t('listing.saved') : t('listing.save')}
            </Button>
          )}
        </div>
        <p className="mt-3 text-base text-ink-2">{t('listing.note')}</p>
      </div>
    </article>
  );
}
