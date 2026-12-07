import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { colors } from './theme';
import type { RouteMapProps } from './RouteMap';

/** Real map (OpenStreetMap tiles) with the route as a green line plus markers. */
export default function RouteMap({ points, markers = [], height = 260 }: RouteMapProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (document.getElementById('rc-map-style')) return;
    const st = document.createElement('style');
    st.id = 'rc-map-style';
    // Warm the pale basemap so it matches the beige theme.
    st.textContent = '.rc-map{background:#F3EDE3}.rc-map .leaflet-tile-pane{filter:sepia(.35) saturate(.85) brightness(.99)}.rc-map .leaflet-control-zoom a{background:#F3EDE3;color:#2A2420;border-color:#D9CDB8}.rc-map .leaflet-control-attribution{background:rgba(243,237,227,.8)}';
    document.head.appendChild(st);
  }, []);

  useEffect(() => {
    if (!ref.current) return;
    const map = L.map(ref.current, { zoomControl: true, attributionControl: true });
    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', { subdomains: 'abcd', maxZoom: 20, attribution: '© OpenStreetMap © CARTO' }).addTo(map);
    const all: L.LatLngExpression[] = [];
    if (points.length > 1) {
      const ll = points.map((p) => [p.lat, p.lon] as [number, number]);
      L.polyline(ll, { color: '#F3EDE3', weight: 9, opacity: 0.95, lineJoin: 'round' }).addTo(map);
      L.polyline(ll, { color: colors.accent, weight: 5, opacity: 1, lineJoin: 'round' }).addTo(map);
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

  return <div ref={ref} className="rc-map" style={{ width: '100%', height, borderRadius: 16, overflow: 'hidden', zIndex: 0 }} />;
}
