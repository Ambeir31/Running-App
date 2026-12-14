import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';
import type { MapRoute, RouteMapProps } from './RouteMap';
import { useTheme } from './ThemeContext';
import { useRemembered } from '@/lib/useRemembered';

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
const STYLES: { name: string; style: any; dark?: boolean }[] = [
  { name: 'Donker', style: 'https://tiles.openfreemap.org/styles/dark', dark: true },
  { name: '3D-kaart', style: 'https://tiles.openfreemap.org/styles/liberty' },
  { name: 'Satelliet', style: SAT_RASTER },
];


const geo = (r: MapRoute) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: r.points.map((p) => [p.lon, p.lat]) } });

/** Full-size, tiltable (3D) map with the candidate routes; tap a line to choose it. */
export default function RouteMap({ routes, selectedId, onSelect, markers = [], start, accentColor, topInset = 0, bottomInset = 0, onPickStart, picking = false }: RouteMapProps) {
  const themeAccent = useTheme().c.accent;
  const accent = accentColor ?? themeAccent;
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const [styleIdx, setStyleIdx] = useRemembered('kaartstijl', 0, (v) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < STYLES.length);
  const live = useRef({ routes, selectedId, onSelect, onPickStart, picking, dark: !!STYLES[styleIdx].dark });
  useEffect(() => { live.current = { routes, selectedId, onSelect, onPickStart, picking, dark: !!STYLES[styleIdx].dark }; });
  const pins = useRef<maplibregl.Marker[]>([]);
  const [tilt, setTilt] = useRemembered('kaart-3d', true, (v) => typeof v === 'boolean');
  const fitted = useRef('');
  const canPick = !!onPickStart;

  function drawRoutes() {
    const m = map.current; if (!m || !m.isStyleLoaded()) return;
    const { routes: rs, selectedId: sel } = live.current;
    const ids = new Set(rs.map((r) => r.id));
    for (const l of m.getStyle().layers ?? []) {
      const mm = /^rt-(?:glow|casing|line)-(.+)$/.exec(l.id);
      if (mm && !ids.has(mm[1])) { m.removeLayer(l.id); if (m.getSource(`rt-${mm[1]}`) && !(m.getStyle().layers ?? []).some((x: any) => x.source === `rt-${mm[1]}`)) m.removeSource(`rt-${mm[1]}`); }
    }
    const order = [...rs].sort((a, b) => Number(a.id === sel) - Number(b.id === sel)); // selected on top
    for (const r of order) {
      const src = `rt-${r.id}`, isSel = r.id === sel;
      if (!m.getSource(src)) m.addSource(src, { type: 'geojson', data: geo(r) });
      else (m.getSource(src) as maplibregl.GeoJSONSource).setData(geo(r));
      if (!m.getLayer(`rt-casing-${r.id}`)) {
        m.addLayer({ id: `rt-glow-${r.id}`, type: 'line', source: src, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': r.color, 'line-width': 18, 'line-blur': 10, 'line-opacity': 0 } });
        m.addLayer({ id: `rt-casing-${r.id}`, type: 'line', source: src, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 9, 'line-opacity': 0.9 } });
        m.addLayer({ id: `rt-line-${r.id}`, type: 'line', source: src, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': r.color, 'line-width': 5, 'line-opacity': 1 } });
        m.on('click', `rt-line-${r.id}`, () => { if (!live.current.picking) live.current.onSelect?.(r.id); });
        m.on('mouseenter', `rt-line-${r.id}`, () => { m.getCanvas().style.cursor = 'pointer'; });
        m.on('mouseleave', `rt-line-${r.id}`, () => { m.getCanvas().style.cursor = ''; });
      }
      const dark = live.current.dark;
      m.setPaintProperty(`rt-glow-${r.id}`, 'line-color', r.color);
      m.setPaintProperty(`rt-line-${r.id}`, 'line-color', r.color);
      m.setPaintProperty(`rt-glow-${r.id}`, 'line-opacity', isSel ? (dark ? 0.6 : 0.35) : 0);
      m.setPaintProperty(`rt-casing-${r.id}`, 'line-color', dark ? '#0A0D0C' : '#ffffff');
      m.setPaintProperty(`rt-casing-${r.id}`, 'line-width', isSel ? 10 : 6);
      m.setPaintProperty(`rt-casing-${r.id}`, 'line-opacity', isSel ? 0.9 : 0.2);
      m.setPaintProperty(`rt-line-${r.id}`, 'line-width', isSel ? 6 : 3.5);
      m.setPaintProperty(`rt-line-${r.id}`, 'line-opacity', isSel ? 1 : 0.35);
      m.moveLayer(`rt-glow-${r.id}`); m.moveLayer(`rt-casing-${r.id}`); m.moveLayer(`rt-line-${r.id}`);
    }
  }

  // create the map once
  useEffect(() => {
    if (!box.current) return;
    const m = new maplibregl.Map({ container: box.current, style: STYLES[styleIdx].style, center: [3.72, 51.05], zoom: 12, pitch: 55, attributionControl: { compact: true } });
    map.current = m;
    let fellBack = false;
    m.on('style.load', drawRoutes);
    // Choosing a start point: the next tap on the map puts the pin there.
    m.on('click', (e) => { if (live.current.picking) live.current.onPickStart?.({ lat: e.lngLat.lat, lon: e.lngLat.lng }); });
    m.on('error', () => { if (!m.isStyleLoaded() && !fellBack && typeof STYLES[styleIdx].style === 'string') { fellBack = true; live.current.dark = false; m.setStyle(OSM_RASTER); } });
    return () => { pins.current.forEach((p) => p.remove()); m.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // style switch
  const firstStyle = useRef(true);
  useEffect(() => {
    live.current.dark = !!STYLES[styleIdx].dark;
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
        const H = box.current?.clientHeight ?? 800;
        let top = topInset + 70, bottom = bottomInset + 30;
        if (top + bottom > H - 120) { const k = Math.max(0, H - 120) / (top + bottom); top *= k; bottom *= k; } // always leave room for the route
        m.fitBounds(b, { padding: { top, bottom, left: 30, right: 30 }, pitch: tilt ? 55 : 0, bearing: 0, duration: 900, maxZoom: 16 });
      } else if (!pts.length && start) {
        m.easeTo({ center: [start.lon, start.lat], zoom: 14, pitch: tilt ? 55 : 0 });
      }
    };
    if (m.isStyleLoaded()) run(); else m.once('style.load', run);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routes, selectedId, start, bottomInset]);

  useEffect(() => { map.current?.easeTo({ pitch: tilt ? 55 : 0, duration: 500 }); }, [tilt]);

  // pick mode: crosshair cursor, map flat so a tap lands where you aim
  useEffect(() => {
    const m = map.current; if (!m) return;
    m.getCanvas().style.cursor = picking ? 'crosshair' : '';
    if (picking) m.easeTo({ pitch: 0, duration: 400 });
  }, [picking]);

  // keep the map credits above the bottom sheet (and the tab bar)
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>('.maplibregl-ctrl-bottom-right');
    if (el) el.style.bottom = `${bottomInset + 4}px`;
  }, [bottomInset]);

  // start + extra markers
  useEffect(() => {
    const m = map.current; if (!m) return;
    pins.current.forEach((p) => p.remove()); pins.current = [];
    const dot = (bg: string, ring = '#fff') => { const d = document.createElement('div'); d.style.cssText = `width:18px;height:18px;border-radius:9px;background:${bg};border:3px solid ${ring};box-shadow:0 0 0 6px ${bg}33,0 2px 6px rgba(0,0,0,.35)`; return d; };
    if (start) {
      const el = dot(accent); el.title = canPick ? 'Start · sleep om te verplaatsen' : 'Start';
      if (canPick) el.style.cursor = 'grab';
      const pin = new maplibregl.Marker({ element: el, draggable: canPick }).setLngLat([start.lon, start.lat]).addTo(m);
      pin.on('dragend', () => { const p = pin.getLngLat(); live.current.onPickStart?.({ lat: p.lat, lon: p.lng }); });
      pins.current.push(pin);
    }
    for (const mk of markers) {
      const el = dot('#F5B13D'); el.title = mk.label;
      pins.current.push(new maplibregl.Marker({ element: el }).setLngLat([mk.pos.lon, mk.pos.lat]).setPopup(new maplibregl.Popup({ offset: 14, closeButton: false }).setText(mk.label)).addTo(m));
    }
  }, [start, markers, accent, canPick]);

  const dk = !!STYLES[styleIdx].dark;
  const btn: React.CSSProperties = { background: dk ? 'rgba(20,25,23,.72)' : 'rgba(255,255,255,.78)', color: dk ? '#F2F5F3' : '#101815', border: `1px solid ${dk ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.12)'}`, borderRadius: 999, padding: '9px 14px', font: '600 13px -apple-system, system-ui, sans-serif', cursor: 'pointer', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)' } as React.CSSProperties;
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <div ref={box} style={{ position: 'absolute', inset: 0, background: dk ? '#0A0D0C' : '#E8ECEA' }} />
      <div style={{ position: 'absolute', right: 12, top: topInset + 12, display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-end' }}>
        <button style={btn} onClick={() => setTilt((t) => !t)}>{tilt ? '3D ✓' : '3D'}</button>
        <button style={btn} onClick={() => setStyleIdx((i) => (i + 1) % STYLES.length)}>{STYLES[styleIdx].name}</button>
      </div>
    </div>
  );
}
