#!/usr/bin/env node
/**
 * Photo retention (docs/OPERATIONS.md): deletes stored photos of items that
 * were withdrawn or rejected more than RETENTION_DAYS ago (default 90).
 * Photos of listed, reserved or handed-off items are kept.
 *
 * Run by the project owner from a trusted machine, never from the app:
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/ops/purge-photos.mjs          (dry run)
 *   ... node scripts/ops/purge-photos.mjs --apply                                            (deletes)
 * The service-role key bypasses row-level security: keep it out of the
 * repository, shell history and the app's environment variables.
 */
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const days = Number(process.env.RETENTION_DAYS ?? 90);
const apply = process.argv.includes('--apply');
if (!url || !key) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(2);
}
if (!Number.isFinite(days) || days < 7) {
  console.error('RETENTION_DAYS must be at least 7.');
  process.exit(2);
}
const sb = createClient(url, key, { auth: { persistSession: false } });
const cutoff = new Date(Date.now() - days * 86400_000).toISOString();

const { data: items, error } = await sb
  .from('equipment')
  .select('org_id, id, inspection, availability, updated_at')
  .or('availability.eq.withdrawn,inspection.eq.rejected')
  .lt('updated_at', cutoff);
if (error) throw new Error(error.message);
const keys = new Set((items ?? []).map((i) => `${i.org_id}/${i.id}`));
const { data: photos, error: e2 } = await sb.from('equipment_photos').select('org_id, equipment_id, path');
if (e2) throw new Error(e2.message);
const doomed = (photos ?? []).filter((p) => keys.has(`${p.org_id}/${p.equipment_id}`));

console.log(JSON.stringify({ event: 'photos.retention', mode: apply ? 'apply' : 'dry-run', retentionDays: days, items: keys.size, photos: doomed.length }));
if (!apply || !doomed.length) process.exit(0);
for (let i = 0; i < doomed.length; i += 100) {
  const chunk = doomed.slice(i, i + 100);
  const r = await sb.storage.from('equipment-photos').remove(chunk.map((p) => p.path));
  if (r.error) throw new Error(r.error.message);
  for (const p of chunk) await sb.from('equipment_photos').delete().eq('org_id', p.org_id).eq('equipment_id', p.equipment_id).eq('path', p.path);
}
console.log(JSON.stringify({ event: 'photos.retention.done', deleted: doomed.length }));
