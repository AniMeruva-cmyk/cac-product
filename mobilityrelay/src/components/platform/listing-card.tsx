'use client';

import Link from 'next/link';
import { Bookmark, BookmarkCheck, MapPin, Truck } from 'lucide-react';
import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { photoUrl, rpc } from '@/lib/supabase/client';
import type { Listing } from '@/lib/platform/api';

/** One public listing. Location is approximate (about a mile) by design. */
export function ListingCard({ l, sb, saved, onSavedChange }: { l: Listing; sb: SupabaseClient | null; saved?: boolean; onSavedChange?: (v: boolean) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const photo = l.photo_paths[0];
  const specs = [
    `Supports ${l.weight_capacity} lb`,
    l.seat_width ? `${l.seat_width} in seat` : null,
    l.seat_depth ? `${l.seat_depth} in deep` : null,
    l.overall_width ? `${l.overall_width} in overall width` : null,
    l.handle_height_min && l.handle_height_max ? `handles ${l.handle_height_min}–${l.handle_height_max} in` : null,
    l.foldable ? 'folds' : null,
  ].filter(Boolean);
  return (
    <Card as="article" className="flex flex-col overflow-hidden" aria-labelledby={`l-${l.org_id}-${l.id}`}>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photoUrl(photo)} alt={`Photo of the ${l.type.toLowerCase()} listed as ${l.id}`} className="aspect-[4/3] w-full object-cover" loading="lazy" />
      ) : (
        <div className="flex aspect-[4/3] items-center justify-center bg-sunken text-sm text-ink-3">No photo provided</div>
      )}
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 id={`l-${l.org_id}-${l.id}`} className="font-bold">{l.type}{l.brand ? ` · ${l.brand}` : ''}</h3>
          <Badge tone="accent">Inspected</Badge>
        </div>
        <p className="mt-1 line-clamp-2 text-sm text-ink-2">{l.description}</p>
        <p className="mt-2 text-xs text-ink-2">{specs.join(' · ')} · {l.condition}</p>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
          <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" aria-hidden />{l.region}{l.distance_miles != null ? ` · about ${Math.round(l.distance_miles)} mi` : ''}</span>
          {l.can_deliver && <span className="inline-flex items-center gap-1"><Truck className="h-3.5 w-3.5" aria-hidden />Delivery possible</span>}
        </p>
        <p className="mt-1 text-xs text-ink-3">Held by {l.org_name} · {l.id}</p>
        <div className="mt-auto flex flex-wrap gap-2 pt-3">
          <Link href={`/account/requests/new?type=${encodeURIComponent(l.type)}`} className="inline-flex h-9 items-center rounded bg-accent px-3 text-sm font-medium text-accent-ink hover:bg-accent/90">Request this type</Link>
          {sb && (
            <Button
              size="sm"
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
              {saved ? <BookmarkCheck className="h-4 w-4" aria-hidden /> : <Bookmark className="h-4 w-4" aria-hidden />}
              {saved ? 'Saved' : 'Save'}
            </Button>
          )}
        </div>
        <p className="mt-2 text-[11px] text-ink-3">Requests are reviewed by the organization; equipment is never promised to a specific person from this page.</p>
      </div>
    </Card>
  );
}
