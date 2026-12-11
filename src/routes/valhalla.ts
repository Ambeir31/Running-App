import { NetworkError } from './ors';
import { loopWaypoints } from './osrm';
import { Fetcher, LatLon, RoutePrefs, RouteRequest, RouteResult } from './types';

/** Public Valhalla instance of OpenStreetMap (no key, CORS enabled). */
export const VALHALLA_BASE = 'https://valhalla1.openstreetmap.de';

/** Pedestrian costing; the preferences nudge it towards quiet streets, paths and green tracks. */
export function pedestrianOptions(prefs: RoutePrefs): Record<string, number> {
  const o: Record<string, number> = {};
  if (prefs.avoidBusy) { o.use_living_streets = 1; o.walkway_factor = 0.7; o.sidewalk_factor = 0.9; o.service_penalty = 30; }
  if (prefs.preferGreen) { o.use_tracks = 0.8; }
  if (prefs.avoidFerries) { o.use_ferry = 0; }
  return o;
}

export function buildValhallaBody(points: LatLon[], prefs: RoutePrefs) {
  return {
    locations: points.map((p, i) => ({ lat: p.lat, lon: p.lon, type: i === 0 || i === points.length - 1 ? 'break' : 'through' })),
    costing: 'pedestrian',
    costing_options: { pedestrian: pedestrianOptions(prefs) },
    directions_options: { units: 'kilometers' },
    directions_type: 'none',
  };
}

/** Decodes a Valhalla/Google style encoded polyline with 6 decimals of precision. */
export function decodePolyline6(str: string): LatLon[] {
  const out: LatLon[] = [];
  let i = 0, lat = 0, lon = 0;
  const next = () => {
    let shift = 0, result = 0, b: number;
    do { b = str.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (i < str.length) { lat += next(); lon += next(); out.push({ lat: lat / 1e6, lon: lon / 1e6 }); }
  return out;
}

export async function fetchValhalla(fetcher: Fetcher, req: RouteRequest, lengthM: number): Promise<Omit<RouteResult, 'onTarget'>> {
  const pts = req.end ? (req.via ? [req.start, req.via, req.end] : [req.start, req.end]) : loopWaypoints(req.start, lengthM, req.seed);
  const url = `${VALHALLA_BASE}/route?json=${encodeURIComponent(JSON.stringify(buildValhallaBody(pts, req.prefs)))}`;
  let res: Awaited<ReturnType<Fetcher>>;
  try { res = await fetcher(url, { method: 'GET', headers: {} }); } catch { throw new NetworkError('Geen verbinding met de routedienst.'); }
  const json = await res.json().catch(() => ({}));
  const legs: { shape: string }[] = json?.trip?.legs ?? [];
  if (!res.ok || !legs.length) throw new Error(json?.error ?? `Route mislukt (${res.status})`);
  return { points: legs.flatMap((l) => decodePolyline6(l.shape)), distanceKm: json.trip.summary?.length ?? 0, source: 'valhalla' };
}
