import { REGIONS } from '@/lib/engine/geo';

/** Deterministic small offset so several fictional records in one town don't overlap. */
export function spot(region: string, id: string): [number, number] {
  const c = REGIONS[region] ?? REGIONS.Charlotte!;
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const a = ((h % 360) * Math.PI) / 180;
  const r = 0.01 + ((h >> 9) % 100) / 5000;
  return [c.lng + r * Math.cos(a), c.lat + r * Math.sin(a)];
}
