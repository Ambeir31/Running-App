import { Fetcher, LatLon, RouteRequest, RouteResult } from './types';

export const ORS_BASE = 'https://api.openrouteservice.org';
const PROFILE = 'foot-walking';

/** Body for openrouteservice directions (GeoJSON). `lengthM` is the loop length to ask for. */
export function buildOrsBody(req: RouteRequest, lengthM: number) {
  const { prefs } = req;
  const avoid: string[] = [];
  if (prefs.avoidHighways) avoid.push('highways');
  if (prefs.avoidFerries) avoid.push('ferries');

  const weightings: Record<string, number> = {};
  if (prefs.preferGreen) weightings.green = 0.8;
  if (prefs.avoidBusy) weightings.quiet = 0.8;

  const options: Record<string, unknown> = {};
  if (avoid.length) options.avoid_features = avoid;
  if (Object.keys(weightings).length) options.profile_params = { weightings };
  if (!req.end) options.round_trip = { length: Math.round(lengthM), points: 3, seed: req.seed ?? 1 };

  return {
    coordinates: req.end ? [[req.start.lon, req.start.lat], [req.end.lon, req.end.lat]] : [[req.start.lon, req.start.lat]],
    elevation: true,
    instructions: false,
    ...(Object.keys(options).length ? { options } : {}),
  };
}

export function parseOrsResponse(json: any): Omit<RouteResult, 'onTarget'> {
  const f = json?.features?.[0];
  if (!f) throw new Error('Geen route gevonden');
  const coords: number[][] = f.geometry?.coordinates ?? [];
  return {
    points: coords.map((c) => ({ lat: c[1], lon: c[0] })),
    distanceKm: (f.properties?.summary?.distance ?? 0) / 1000,
    ascentM: f.properties?.ascent,
    descentM: f.properties?.descent,
  };
}

export async function fetchOrs(fetcher: Fetcher, apiKey: string, req: RouteRequest, lengthM: number) {
  const res = await fetcher(`${ORS_BASE}/v2/directions/${PROFILE}/geojson`, {
    method: 'POST',
    headers: { Authorization: apiKey, 'Content-Type': 'application/json', Accept: 'application/geo+json' },
    body: JSON.stringify(buildOrsBody(req, lengthM)),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) throw new Error('API-sleutel ongeldig of niet toegestaan');
    if (res.status === 429) throw new Error('Te veel aanvragen, probeer het zo opnieuw');
    throw new Error(json?.error?.message ?? `Route aanvragen mislukt (${res.status})`);
  }
  return parseOrsResponse(json);
}

export type { LatLon };

/** Looks up an address/place name; `near` biases the result to the runner's area. */
export async function geocode(fetcher: Fetcher, apiKey: string, text: string, near?: LatLon): Promise<LatLon> {
  const q = new URLSearchParams({ api_key: apiKey, text, size: '1' });
  if (near) { q.set('focus.point.lat', String(near.lat)); q.set('focus.point.lon', String(near.lon)); }
  const res = await fetcher(`${ORS_BASE}/geocode/search?${q.toString()}`, { method: 'GET', headers: { Accept: 'application/json' } });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(res.status === 401 || res.status === 403 ? 'API-sleutel ongeldig of niet toegestaan' : `Adres zoeken mislukt (${res.status})`);
  const c = json?.features?.[0]?.geometry?.coordinates;
  if (!c) throw new Error(`Geen plaats gevonden voor "${text}"`);
  return { lat: c[1], lon: c[0] };
}
