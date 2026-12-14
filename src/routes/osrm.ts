import { NetworkError, geocode as orsGeocode } from './ors';
import { Fetcher, LatLon, RouteRequest, RouteResult } from './types';

export const OSRM_BASE = 'https://routing.openstreetmap.de/routed-foot/route/v1/foot';
const DETOUR = 1.3; // roads are ~30% longer than a straight circle

/** Loop = start -> two more points on a circle through the start -> back to start. Seed rotates the loop. */
export function loopWaypoints(start: LatLon, lengthM: number, seed = 1): LatLon[] {
  const r = lengthM / (2 * Math.PI * DETOUR);
  const bearing = ((seed * 137.5) % 360) * (Math.PI / 180);
  const mPerDegLat = 111320, mPerDegLon = 111320 * Math.cos(start.lat * (Math.PI / 180));
  const center = { x: Math.sin(bearing) * r, y: Math.cos(bearing) * r };
  const at = (deg: number): LatLon => {
    const a = Math.atan2(-center.x, -center.y) + deg * (Math.PI / 180); // angle of start seen from centre, rotated
    return { lat: start.lat + (center.y + Math.cos(a) * r) / mPerDegLat, lon: start.lon + (center.x + Math.sin(a) * r) / mPerDegLon };
  };
  return [start, at(120), at(240), start];
}

export function osrmUrl(points: LatLon[]): string {
  return `${OSRM_BASE}/${points.map((p) => `${p.lon.toFixed(6)},${p.lat.toFixed(6)}`).join(';')}?overview=full&geometries=geojson`;
}

export async function fetchOsrm(fetcher: Fetcher, req: RouteRequest, lengthM: number): Promise<Omit<RouteResult, 'onTarget'>> {
  const pts = req.end ? (req.via ? [req.start, req.via, req.end] : [req.start, req.end]) : loopWaypoints(req.start, lengthM, req.seed);
  let res: Awaited<ReturnType<Fetcher>>;
  try { res = await fetcher(osrmUrl(pts), { method: 'GET', headers: {} }); } catch { throw new NetworkError('Geen verbinding met de routedienst.'); }
  const json = await res.json().catch(() => ({}));
  const route = json?.routes?.[0];
  if (!res.ok || !route) throw new Error(`Basisroute mislukt (${res.status})`);
  return { points: (route.geometry?.coordinates ?? []).map((c: number[]) => ({ lat: c[1], lon: c[0] })), distanceKm: route.distance / 1000, source: 'osrm' };
}

/** Place search without a key (OpenStreetMap Nominatim). */
export async function geocodeNominatim(fetcher: Fetcher, text: string, near?: LatLon): Promise<LatLon> {
  const q = new URLSearchParams({ format: 'json', limit: '1', q: text });
  if (near) { q.set('viewbox', `${near.lon - 0.5},${near.lat + 0.5},${near.lon + 0.5},${near.lat - 0.5}`); }
  let res: Awaited<ReturnType<Fetcher>>;
  try { res = await fetcher(`https://nominatim.openstreetmap.org/search?${q.toString()}`, { method: 'GET', headers: {} }); } catch { throw new NetworkError('Adres zoeken lukt niet (geen verbinding).'); }
  const json = await res.json().catch(() => []);
  const hit = Array.isArray(json) ? json[0] : undefined;
  if (!res.ok || !hit) throw new Error(`Geen plaats gevonden voor "${text}"`);
  return { lat: Number(hit.lat), lon: Number(hit.lon) };
}

/** Short name (street + number, or place) of a point, for "Start: …". Undefined when unknown. */
export async function reverseNominatim(fetcher: Fetcher, p: LatLon): Promise<string | undefined> {
  try {
    const q = new URLSearchParams({ format: 'json', lat: String(p.lat), lon: String(p.lon), zoom: '18', addressdetails: '1' });
    const res = await fetcher(`https://nominatim.openstreetmap.org/reverse?${q.toString()}`, { method: 'GET', headers: {} });
    if (!res.ok) return undefined;
    const a = (await res.json())?.address ?? {};
    const street = a.road ?? a.pedestrian ?? a.footway ?? a.path ?? a.square;
    const place = a.village ?? a.town ?? a.city ?? a.suburb;
    return [street && [street, a.house_number].filter(Boolean).join(' '), place].filter(Boolean).join(', ') || undefined;
  } catch { return undefined; }
}

/** Uses openrouteservice when a key works, otherwise Nominatim. */
export async function geocodeAny(fetcher: Fetcher, apiKey: string, text: string, near?: LatLon): Promise<LatLon> {
  if (apiKey) {
    try { return await orsGeocode(fetcher, apiKey, text, near); } catch (e) { if (!(e instanceof NetworkError)) { /* bad key etc: fall through to Nominatim */ } }
  }
  return geocodeNominatim(fetcher, text, near);
}
