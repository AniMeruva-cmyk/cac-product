'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';

export interface MapPoint {
  id: string;
  lat: number;
  lng: number;
  label: string;
  detail?: string;
  kind?: 'org' | 'item' | 'request' | 'you';
}

const STYLE = 'https://tiles.openfreemap.org/styles/positron';
/** Used when the tile server is unreachable: pins and routes still render on a plain background. */
const FALLBACK_STYLE = { version: 8 as const, sources: {}, layers: [{ id: 'bg', type: 'background' as const, paint: { 'background-color': '#e9efec' } }] };
const COLORS: Record<NonNullable<MapPoint['kind']>, string> = { org: '#1d4ed8', item: '#0f766e', request: '#b45309', you: '#7c3aed' };

/**
 * OpenStreetMap-based map (MapLibre GL + OpenFreeMap tiles, no API key).
 * Supplemental only: every page that shows a map also shows the same
 * information as an accessible list.
 */
export function MapView({ points, center, zoom = 8, radiusMiles, className, label, lines }: {
  points: MapPoint[];
  center?: [number, number];
  zoom?: number;
  radiusMiles?: number | null;
  className?: string;
  label: string;
  lines?: { from: [number, number]; to: [number, number]; id: string }[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import('maplibre-gl').Map | null>(null);
  const markers = useRef<import('maplibre-gl').Marker[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const ml = (await import('maplibre-gl')).default;
        if (cancelled || !ref.current) return;
        const c = center ?? (points[0] ? [points[0].lng, points[0].lat] : [-80.84, 35.23]);
        const map = new ml.Map({ container: ref.current, style: STYLE, center: c as [number, number], zoom, attributionControl: false, cooperativeGestures: true });
        map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right');
        let fellBack = false;
        map.on('error', (e) => {
          if (fellBack || map.loaded()) return;
          fellBack = true;
          setFailed(e.error?.message ?? 'Map tiles could not load');
          map.setStyle(FALLBACK_STYLE);
        });
        map.on('load', () => setReady(true));
        mapRef.current = map;
      } catch (e) {
        setFailed(e instanceof Error ? e.message : 'Map unavailable');
      }
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    (async () => {
      const ml = (await import('maplibre-gl')).default;
      markers.current.forEach((m) => m.remove());
      markers.current = points.map((p) => {
        // Pins are a visual supplement; every page lists the same information as text,
        // so markers are hidden from assistive technology rather than adding a long
        // sequence of tiny, overlapping focus targets.
        const el = document.createElement('div');
        el.setAttribute('aria-hidden', 'true');
        el.title = p.label;
        el.style.cssText = `width:20px;height:20px;border-radius:9999px;border:2px solid white;box-shadow:0 1px 3px rgba(0,0,0,.4);background:${COLORS[p.kind ?? 'item']};cursor:pointer`;
        const popup = new ml.Popup({ offset: 12, closeButton: true }).setDOMContent(popupNode(p));
        const mk = new ml.Marker({ element: el }).setLngLat([p.lng, p.lat]).setPopup(popup).addTo(map);
        el.setAttribute('tabindex', '-1');
        el.removeAttribute('role');
        el.removeAttribute('aria-label');
        return mk;
      });
      if (!center && points.length > 1) {
        const b = new ml.LngLatBounds();
        points.forEach((p) => b.extend([p.lng, p.lat]));
        map.fitBounds(b, { padding: 48, maxZoom: 11, duration: 0 });
      }
      const src = map.getSource('mr-lines') as import('maplibre-gl').GeoJSONSource | undefined;
      const data = { type: 'FeatureCollection' as const, features: (lines ?? []).map((l) => ({ type: 'Feature' as const, properties: { id: l.id }, geometry: { type: 'LineString' as const, coordinates: [l.from, l.to] } })) };
      if (ready) {
        if (src) src.setData(data);
        else {
          map.addSource('mr-lines', { type: 'geojson', data });
          map.addLayer({ id: 'mr-lines', type: 'line', source: 'mr-lines', paint: { 'line-color': '#0f766e', 'line-width': 2, 'line-dasharray': [2, 1] } });
        }
        const rs = map.getSource('mr-radius') as import('maplibre-gl').GeoJSONSource | undefined;
        const circle = radiusMiles && center ? circleGeo(center, radiusMiles) : { type: 'FeatureCollection' as const, features: [] };
        if (rs) rs.setData(circle as never);
        else {
          map.addSource('mr-radius', { type: 'geojson', data: circle as never });
          map.addLayer({ id: 'mr-radius', type: 'line', source: 'mr-radius', paint: { 'line-color': '#7c3aed', 'line-width': 1.5 } });
        }
      }
    })();
  }, [points, lines, ready, radiusMiles, center]);

  useEffect(() => {
    if (center && mapRef.current) mapRef.current.jumpTo({ center });
  }, [center]);

  return (
    <div className={`relative ${className ?? ''}`}>
      <div ref={ref} role="region" aria-label={`${label} (map; the same information is listed on this page)`} className="h-full min-h-[320px] w-full overflow-hidden rounded-md border border-line bg-sunken" />
      {/* Static credit rendered by React (text, not HTML). MapLibre's own attribution control
          injects the remote style's attribution HTML via innerHTML, so it is turned off. */}
      <p className="mt-1 text-sm text-ink-2">Map tiles: OpenFreeMap · © OpenMapTiles · Data © OpenStreetMap contributors</p>
      {failed && <p role="status" className="absolute bottom-10 left-2 right-12 rounded bg-surface/90 px-2 py-1 text-xs text-ink-2">Street map unavailable; showing pins without background tiles. Everything here is also in the list.</p>}
    </div>
  );
}

function popupNode(p: MapPoint): HTMLElement {
  const d = document.createElement('div');
  d.style.cssText = 'font: 13px system-ui; color:#111; max-width:220px';
  const b = document.createElement('strong');
  b.textContent = p.label;
  d.appendChild(b);
  if (p.detail) {
    const s = document.createElement('div');
    s.textContent = p.detail;
    d.appendChild(s);
  }
  return d;
}

function circleGeo([lng, lat]: [number, number], miles: number) {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * 2 * Math.PI;
    pts.push([lng + ((miles / 69) * Math.cos(a)) / Math.cos((lat * Math.PI) / 180), lat + (miles / 69) * Math.sin(a)]);
  }
  return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pts } }] };
}
