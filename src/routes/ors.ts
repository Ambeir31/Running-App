import { Fetcher, LatLon, RouteRequest, RouteResult } from './types';

/** api.openrouteservice.org is gone (410 since 2026-11-24); HeiGIT moved it to api.heigit.org. Path format is tried in this order. */
export const ORS_BASES = ['https://api.heigit.org/openrouteservice', 'https://api.heigit.org'];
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

/** Removes whitespace/invisible characters that sneak in when pasting a key. */
export const cleanKey = (k: string) => repairKey(k.replace(/[^\x21-\x7E]/g, '').replace(/^(Bearer|Token)/i, ''));

const decodesToKey = (k: string) => {
  try { const j = JSON.parse(typeof atob === 'function' ? atob(k) : Buffer.from(k, 'base64').toString('binary')); return typeof j?.org === 'string'; } catch { return false; }
};

/** Keys from openrouteservice are base64 JSON (start with "eyJ"). Repairs a stray extra character near the end. */
export function repairKey(k: string): string {
  if (!k.startsWith('eyJ') || decodesToKey(k)) return k;
  for (let i = k.length - 1; i >= Math.max(0, k.length - 6); i--) {
    const c = k.slice(0, i) + k.slice(i + 1);
    if (decodesToKey(c)) return c;
  }
  return k;
}

export function keyProblem(k: string): string | null {
  const c = cleanKey(k);
  if (c.length < 20) return 'Die sleutel is te kort. Kopieer de héle lange sleutel.';
  if (!/^[A-Za-z0-9=_.\-+/]+$/.test(c)) return 'De sleutel bevat vreemde tekens. Kopieer enkel de sleutel zelf.';
  if (c.startsWith('eyJ') && !decodesToKey(c)) return 'Deze sleutel lijkt beschadigd (fout teken of afgeknipt). Kopieer hem opnieuw met de kopieerknop op openrouteservice.org.';
  return null;
}

export class NetworkError extends Error {}
const NETWORK_MSG = 'Kan openrouteservice niet bereiken (netwerk, VPN, contentblocker of CORS). Probeer wifi/4G te wisselen of een andere browser.';

function httpError(status: number, json: any): Error {
  if (status === 401 || status === 403) return new Error(`API-sleutel ongeldig of niet toegestaan (${status}). Controleer of je de sleutel van openrouteservice.org gebruikt.`);
  if (status === 429) return new Error('Te veel aanvragen, probeer het zo opnieuw');
  return new Error(json?.error?.message ?? `Route aanvragen mislukt (${status})`);
}

export async function fetchOrs(fetcher: Fetcher, apiKey: string, req: RouteRequest, lengthM: number) {
  const key = cleanKey(apiKey);
  const body = JSON.stringify(buildOrsBody(req, lengthM));
  let res: Awaited<ReturnType<Fetcher>> | undefined;
  for (const base of ORS_BASES) {
    const url = `${base}/v2/directions/${PROFILE}/geojson`;
    // First: key in the URL and no custom headers (avoids a CORS preflight). Second: key in the header.
    const attempts: { u: string; headers: Record<string, string> }[] = [
      { u: `${url}?api_key=${encodeURIComponent(key)}`, headers: { 'Content-Type': 'application/json' } },
      { u: url, headers: { Authorization: key, 'Content-Type': 'application/json', Accept: 'application/geo+json' } },
    ];
    let r: typeof res;
    for (const a of attempts) {
      try { r = await fetcher(a.u, { method: 'POST', headers: a.headers, body }); break; } catch { /* network/CORS: try next */ }
    }
    if (!r) continue;
    res = r;
    if (r.status !== 404 && r.status !== 410) break; // wrong path on this base: try the next one
  }
  if (!res) throw new NetworkError(NETWORK_MSG);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw httpError(res.status, json);
  return { ...parseOrsResponse(json), source: 'ors' as const };
}

/** Checks the key in two steps (simple lookup, then a tiny route) and says exactly what went wrong. */
export async function testKey(fetcher: Fetcher, apiKey: string): Promise<string> {
  const problem = keyProblem(apiKey);
  if (problem) return `✗ ${problem}`;
  try { await geocode(fetcher, apiKey, 'Gent'); }
  catch (e: any) { return `✗ Stap 1 (sleutel): ${e?.message ?? 'mislukt'}${e instanceof NetworkError ? ' Dit kan ook betekenen dat de sleutel niet klopt: openrouteservice antwoordt een foute sleutel zonder toestemming, en dan ziet je browser dit als een netwerkfout.' : ''}`; }
  try {
    await fetchOrs(fetcher, apiKey, { start: { lat: 51.0543, lon: 3.7174 }, end: { lat: 51.0563, lon: 3.7194 }, distanceKm: 0.3, prefs: { avoidHighways: false, avoidBusy: false, preferGreen: false, avoidFerries: false } }, 0);
    return '✓ Sleutel werkt';
  } catch (e: any) {
    if (e instanceof NetworkError) return '✓ Sleutel is geldig, maar je browser blokkeert de routeaanvraag (CORS). De app gebruikt daarom automatisch de basisroute (zonder voorkeuren voor rustig/groen).';
    return `✗ Stap 2 (route): ${e?.message ?? 'mislukt'}`;
  }
}

export type { LatLon };

/** Looks up an address/place name; `near` biases the result to the runner's area. */
export async function geocode(fetcher: Fetcher, apiKey: string, text: string, near?: LatLon): Promise<LatLon> {
  const q = new URLSearchParams({ api_key: cleanKey(apiKey), text, size: '1' });
  if (near) { q.set('focus.point.lat', String(near.lat)); q.set('focus.point.lon', String(near.lon)); }
  let res: Awaited<ReturnType<Fetcher>> | undefined;
  for (const base of ORS_BASES) {
    try { res = await fetcher(`${base}/geocode/search?${q.toString()}`, { method: 'GET', headers: {} }); } catch { continue; }
    if (res.status !== 404 && res.status !== 410) break;
  }
  if (!res) throw new NetworkError(NETWORK_MSG);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(res.status === 401 || res.status === 403 ? `API-sleutel ongeldig of niet toegestaan (${res.status})` : `Adres zoeken mislukt (${res.status})`);
  const c = json?.features?.[0]?.geometry?.coordinates;
  if (!c) throw new Error(`Geen plaats gevonden voor "${text}"`);
  return { lat: c[1], lon: c[0] };
}
