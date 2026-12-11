import { Fetcher, LatLon } from './types';

export const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';

export interface Track { name: string; pos: LatLon; distanceKm: number }

export function haversineKm(a: LatLon, b: LatLon): number {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Overpass query: athletics tracks (leisure=track + sport=athletics/running) around a point. */
export function buildOverpassQuery(center: LatLon, radiusM: number): string {
  const around = `(around:${Math.round(radiusM)},${center.lat},${center.lon})`;
  return `[out:json][timeout:20];(way["leisure"="track"]["sport"~"^(athletics|running)$"]${around};relation["leisure"="track"]["sport"="athletics"]${around};);out center tags;`;
}

/** Parses an Overpass response into tracks sorted by distance (duplicates closer than 100 m are merged). */
export function parseOverpass(json: any, from: LatLon): Track[] {
  const out: Track[] = [];
  for (const el of json?.elements ?? []) {
    const lat = el.center?.lat ?? el.lat, lon = el.center?.lon ?? el.lon;
    if (typeof lat !== 'number' || typeof lon !== 'number') continue;
    const pos = { lat, lon };
    out.push({ name: el.tags?.name || el.tags?.operator || 'Atletiekpiste', pos, distanceKm: haversineKm(from, pos) });
  }
  out.sort((a, b) => a.distanceKm - b.distanceKm);
  return out.filter((t, i) => !out.slice(0, i).some((o) => haversineKm(o.pos, t.pos) < 0.1));
}

export async function findTracks(fetcher: Fetcher, center: LatLon, radiusKm = 15): Promise<Track[]> {
  const res = await fetcher(OVERPASS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `data=${encodeURIComponent(buildOverpassQuery(center, radiusKm * 1000))}`,
  });
  if (!res.ok) throw new Error(`Pistes zoeken mislukt (${res.status})`);
  return parseOverpass(await res.json(), center);
}

export interface TrackWorkout {
  warmupKm: number;
  cooldownKm: number;
  lines: string[];
}

/** Turns a session (interval/tempo, total km) into a track workout on a 400 m track. */
export function trackWorkout(type: 'interval' | 'tempo', km: number): TrackWorkout {
  const warmupKm = km >= 8 ? 2 : 1.5, cooldownKm = km >= 8 ? 1.5 : 1;
  const workKm = Math.max(km - warmupKm - cooldownKm, 1);
  if (type === 'tempo') {
    const laps = Math.max(Math.round((workKm * 1000) / 400), 4);
    return { warmupKm, cooldownKm, lines: [`Warming-up ${warmupKm} km rustig`, `Tempo: ${laps} ronden (${(laps * 0.4).toFixed(1)} km) aan één stuk`, `Cooling-down ${cooldownKm} km rustig`] };
  }
  const repM = workKm >= 5 ? 1000 : workKm >= 2.5 ? 800 : 400;
  const recM = repM / 2;
  const reps = Math.max(Math.round((workKm * 1000) / (repM + recM)), 3);
  return {
    warmupKm, cooldownKm,
    lines: [
      `Warming-up ${warmupKm} km rustig + 4 versnellingen`,
      `${reps} × ${repM} m snel (${repM / 400} ${repM === 400 ? 'ronde' : 'ronden'}), herstel ${recM} m drafje`,
      `Cooling-down ${cooldownKm} km rustig`,
    ],
  };
}
