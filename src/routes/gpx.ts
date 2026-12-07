import { LatLon } from './types';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** GPX track, importable in Garmin Connect (courses) or any running app. */
export function toGpx(name: string, points: LatLon[]): string {
  const pts = points.map((p) => `      <trkpt lat="${p.lat.toFixed(6)}" lon="${p.lon.toFixed(6)}"/>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Running Coach" xmlns="http://www.topografix.com/GPX/1/1">\n  <trk>\n    <name>${esc(name)}</name>\n    <trkseg>\n${pts}\n    </trkseg>\n  </trk>\n</gpx>\n`;
}

/** Normalises points to a width x height box for drawing (flips latitude, keeps aspect ratio). */
export function projectPoints(points: LatLon[], width: number, height: number, pad = 12): [number, number][] {
  if (points.length === 0) return [];
  const lats = points.map((p) => p.lat), lons = points.map((p) => p.lon);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLon = Math.min(...lons), maxLon = Math.max(...lons);
  const kx = Math.cos(((minLat + maxLat) / 2) * (Math.PI / 180));
  const w = Math.max((maxLon - minLon) * kx, 1e-9), h = Math.max(maxLat - minLat, 1e-9);
  const scale = Math.min((width - 2 * pad) / w, (height - 2 * pad) / h);
  const ox = (width - w * scale) / 2, oy = (height - h * scale) / 2;
  return points.map((p) => [ox + (p.lon - minLon) * kx * scale, oy + (maxLat - p.lat) * scale]);
}
