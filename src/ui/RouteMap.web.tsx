import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { colors } from './theme';
import type { RouteMapProps } from './RouteMap';

let lastLayer = 0; // remembered across redraws (a new route variant rebuilds the map)

/** Real map (OpenStreetMap tiles) with the route as a green line plus markers. */
export default function RouteMap({ points, markers = [], height = 260 }: RouteMapProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (document.getElementById('rc-map-style')) return;
    const st = document.createElement('style');
    st.id = 'rc-map-style';
    // Warm the pale basemap so it matches the beige theme.
    st.textContent = '.rc-map{background:#F3EDE3}.rc-map .leaflet-control-layers-toggle{background-image:none!important;width:auto!important;height:auto!important;padding:6px 10px;font:600 13px sans-serif;color:#2A2420}.rc-map .leaflet-control-layers-toggle::after{content:\'Kaart ▾\'}.rc-map .leaflet-control-layers{background:#F3EDE3;border:1px solid #D9CDB8;font:14px sans-serif;color:#2A2420}.rc-map .leaflet-control-zoom a{background:#F3EDE3;color:#2A2420;border-color:#D9CDB8}.rc-map .leaflet-control-attribution{background:rgba(243,237,227,.8)}';
    document.head.appendChild(st);
  }, []);

  useEffect(() => {
    if (!ref.current) return;
    const map = L.map(ref.current, { zoomControl: true, attributionControl: true });
    const layers: [string, L.TileLayer][] = [
      ['Straten', L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' })],
      ['Licht', L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', { subdomains: 'abcd', maxZoom: 20, attribution: '© OpenStreetMap © CARTO' })],
      ['Satelliet', L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Tiles © Esri' })],
      ['Terrein', L.tileLayer('https://tile.opentopomap.org/{z}/{x}/{y}.png', { maxZoom: 17, attribution: '© OpenStreetMap, SRTM | © OpenTopoMap' })],
    ];
    // Switch to the next map automatically when tiles keep failing to load.
    let active = Math.min(lastLayer, layers.length - 1), errors = 0, loaded = 0;
    const activate = (i: number) => { layers[active][1].remove(); active = i; lastLayer = i; errors = 0; loaded = 0; layers[active][1].addTo(map); };
    layers.forEach(([, l], i) => {
      l.on('tileload', () => { if (i === active) loaded++; });
      l.on('tileerror', () => { if (i === active && ++errors >= 4 && loaded === 0 && active < layers.length - 1) activate(active + 1); });
    });
    layers[active][1].addTo(map);
    L.control.layers(Object.fromEntries(layers.map(([n, l]) => [n, l])), undefined, { position: 'topright', collapsed: true }).addTo(map);
    map.on('baselayerchange', (e: any) => { const i = layers.findIndex(([n]) => n === e.name); if (i >= 0) { active = i; lastLayer = i; errors = 0; loaded = 0; } });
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
