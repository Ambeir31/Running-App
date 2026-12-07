import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { colors } from './theme';
import type { RouteMapProps } from './RouteMap';

/** Real map (OpenStreetMap tiles) with the route as a green line plus markers. */
export default function RouteMap({ points, markers = [], height = 260 }: RouteMapProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    const map = L.map(ref.current, { zoomControl: true, attributionControl: true });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    const all: L.LatLngExpression[] = [];
    if (points.length > 1) {
      const ll = points.map((p) => [p.lat, p.lon] as [number, number]);
      L.polyline(ll, { color: colors.accent, weight: 5, opacity: 0.9 }).addTo(map);
      all.push(...ll);
      L.circleMarker(ll[0], { radius: 8, color: '#fff', weight: 3, fillColor: colors.text, fillOpacity: 1 }).bindTooltip('Start').addTo(map);
    }
    for (const m of markers) {
      L.circleMarker([m.pos.lat, m.pos.lon], { radius: 9, color: '#fff', weight: 3, fillColor: '#C0562B', fillOpacity: 1 }).bindTooltip(m.label, { permanent: true, direction: 'top' }).addTo(map);
      all.push([m.pos.lat, m.pos.lon]);
    }
    if (all.length) map.fitBounds(L.latLngBounds(all as [number, number][]), { padding: [24, 24] });
    else map.setView([51.05, 3.72], 12);
    setTimeout(() => map.invalidateSize(), 50);
    return () => { map.remove(); };
  }, [points, markers]);

  return <div ref={ref} style={{ width: '100%', height, borderRadius: 16, overflow: 'hidden', zIndex: 0 }} />;
}
