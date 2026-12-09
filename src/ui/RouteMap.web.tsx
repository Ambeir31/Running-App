import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import type { MapRoute, RouteMapProps } from './RouteMap';

const OSM_RASTER: any = {
  version: 8,
  sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: '© OpenStreetMap' } },
  layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
};
const SAT_RASTER: any = {
  version: 8,
  sources: { sat: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 19, attribution: 'Tiles © Esri' } },
  layers: [{ id: 'sat', type: 'raster', source: 'sat' }],
};
const STYLES: { name: string; style: any }[] = [
  { name: '3D-kaart', style: 'https://tiles.openfreemap.org/styles/liberty' },
  { name: 'Satelliet', style: SAT_RASTER },
  { name: 'Eenvoudig', style: OSM_RASTER },
];

let lastStyle = 0; // remembered when the screen redraws

const geo = (r: MapRoute) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: r.points.map((p) => [p.lon, p.lat]) } });

/** Full-size, tiltable (3D) map with the candidate routes; tap a line to choose it. */
export default function RouteMap({ routes, selectedId, onSelect, markers = [], start, topInset = 0, bottomInset = 0 }: RouteMapProps) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const live = useRef({ routes, selectedId, onSelect });
  useEffect(() => { live.current = { routes, selectedId, onSelect }; });
  const pins = useRef<maplibregl.Marker[]>([]);
  const [styleIdx, setStyleIdx] = useState(Math.min(lastStyle, STYLES.length - 1));
  const [tilt, setTilt] = useState(true);
  const fitted = useRef('');

  function drawRoutes() {
    const m = map.current; if (!m || !m.isStyleLoaded()) return;
    const { routes: rs, selectedId: sel } = live.current;
    const ids = new Set(rs.map((r) => r.id));
    for (const l of m.getStyle().layers ?? []) {
      const mm = /^rt-(?:casing|line)-(.+)$/.exec(l.id);
      if (mm && !ids.has(mm[1])) { m.removeLayer(l.id); if (m.getSource(`rt-${mm[1]}`) && !(m.getStyle().layers ?? []).some((x: any) => x.source === `rt-${mm[1]}`)) m.removeSource(`rt-${mm[1]}`); }
    }
    const order = [...rs].sort((a, b) => Number(a.id === sel) - Number(b.id === sel)); // selected on top
    for (const r of order) {
      const src = `rt-${r.id}`, isSel = r.id === sel;
      if (!m.getSource(src)) m.addSource(src, { type: 'geojson', data: geo(r) });
      else (m.getSource(src) as maplibregl.GeoJSONSource).setData(geo(r));
      if (!m.getLayer(`rt-casing-${r.id}`)) {
        m.addLayer({ id: `rt-casing-${r.id}`, type: 'line', source: src, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 9, 'line-opacity': 0.9 } });
        m.addLayer({ id: `rt-line-${r.id}`, type: 'line', source: src, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': r.color, 'line-width': 5, 'line-opacity': 1 } });
        m.on('click', `rt-line-${r.id}`, () => live.current.onSelect?.(r.id));
        m.on('mouseenter', `rt-line-${r.id}`, () => { m.getCanvas().style.cursor = 'pointer'; });
        m.on('mouseleave', `rt-line-${r.id}`, () => { m.getCanvas().style.cursor = ''; });
      }
      m.setPaintProperty(`rt-casing-${r.id}`, 'line-width', isSel ? 11 : 7);
      m.setPaintProperty(`rt-casing-${r.id}`, 'line-opacity', isSel ? 0.95 : 0.55);
      m.setPaintProperty(`rt-line-${r.id}`, 'line-width', isSel ? 6 : 3.5);
      m.setPaintProperty(`rt-line-${r.id}`, 'line-opacity', isSel ? 1 : 0.7);
      m.moveLayer(`rt-casing-${r.id}`); m.moveLayer(`rt-line-${r.id}`);
    }
  }

  // create the map once
  useEffect(() => {
    if (!box.current) return;
    const m = new maplibregl.Map({ container: box.current, style: STYLES[styleIdx].style, center: [3.72, 51.05], zoom: 12, pitch: 55, attributionControl: { compact: true } });
    map.current = m;
    let fellBack = false;
    m.on('style.load', drawRoutes);
    m.on('error', () => { if (!m.isStyleLoaded() && !fellBack && STYLES[styleIdx].name === '3D-kaart') { fellBack = true; m.setStyle(OSM_RASTER); } });
    return () => { pins.current.forEach((p) => p.remove()); m.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // style switch
  const firstStyle = useRef(true);
  useEffect(() => {
    lastStyle = styleIdx;
    if (firstStyle.current) { firstStyle.current = false; return; }
    map.current?.setStyle(STYLES[styleIdx].style);
  }, [styleIdx]);

  // routes / selection
  useEffect(() => {
    const m = map.current; if (!m) return;
    const run = () => {
      drawRoutes();
      const key = routes.map((r) => r.id + r.points.length).join('|') + `@${Math.round(bottomInset / 40)}`;
      const pts = routes.flatMap((r) => r.points);
      if (key !== fitted.current && pts.length) {
        fitted.current = key;
        const b = new maplibregl.LngLatBounds();
        pts.forEach((p) => b.extend([p.lon, p.lat]));
        m.fitBounds(b, { padding: { top: topInset + 70, bottom: bottomInset + 30, left: 30, right: 30 }, pitch: tilt ? 55 : 0, bearing: 0, duration: 900, maxZoom: 16 });
      } else if (!pts.length && start) {
        m.easeTo({ center: [start.lon, start.lat], zoom: 14, pitch: tilt ? 55 : 0 });
      }
    };
    if (m.isStyleLoaded()) run(); else m.once('style.load', run);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routes, selectedId, start, bottomInset]);

  useEffect(() => { map.current?.easeTo({ pitch: tilt ? 55 : 0, duration: 500 }); }, [tilt]);

  // start + extra markers
  useEffect(() => {
    const m = map.current; if (!m) return;
    pins.current.forEach((p) => p.remove()); pins.current = [];
    const dot = (bg: string) => { const d = document.createElement('div'); d.style.cssText = `width:18px;height:18px;border-radius:9px;background:${bg};border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)`; return d; };
    if (start) pins.current.push(new maplibregl.Marker({ element: dot('#2A2420') }).setLngLat([start.lon, start.lat]).addTo(m));
    for (const mk of markers) {
      const el = dot('#C0562B'); el.title = mk.label;
      pins.current.push(new maplibregl.Marker({ element: el }).setLngLat([mk.pos.lon, mk.pos.lat]).setPopup(new maplibregl.Popup({ offset: 14, closeButton: false }).setText(mk.label)).addTo(m));
    }
  }, [start, markers]);

  const btn: React.CSSProperties = { background: 'rgba(243,237,227,.95)', color: '#2A2420', border: '1px solid #D9CDB8', borderRadius: 18, padding: '8px 12px', font: '600 13px sans-serif', cursor: 'pointer', boxShadow: '0 1px 4px rgba(0,0,0,.2)' };
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <div ref={box} style={{ position: 'absolute', inset: 0 }} />
      <div style={{ position: 'absolute', right: 12, top: topInset + 12, display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-end' }}>
        <button style={btn} onClick={() => setTilt((t) => !t)}>{tilt ? '3D ✓' : '3D'}</button>
        <button style={btn} onClick={() => setStyleIdx((i) => (i + 1) % STYLES.length)}>{STYLES[styleIdx].name} ▾</button>
      </div>
    </div>
  );
}
