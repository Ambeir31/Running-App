import { Activity } from '../domain/activities';
import type { Wellness } from './garmin';

/**
 * intervals.icu (free): Garmin Connect sends every activity and the daily recovery data there, and a personal
 * API key lets this app read them. Calls go through the bridge (it only passes them on and stores nothing);
 * without a bridge the app calls intervals.icu itself.
 * Note: activities intervals.icu got from Strava are not available in its API; the ones from Garmin are.
 */
export interface IntervalsLink { key: string; connectedAt: string; name?: string; lastSync?: number }
export interface IntervalsActivity {
  id: string | number; type?: string; start_date_local?: string; distance?: number; moving_time?: number; elapsed_time?: number;
  average_heartrate?: number; max_heartrate?: number; total_elevation_gain?: number;
}
export interface IntervalsWellness { id: string; restingHR?: number; hrv?: number; sleepSecs?: number; sleepScore?: number; stress?: number; steps?: number }
type Fetch = typeof fetch;

const RUN = /RUN/;
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Clean a pasted key: no spaces, line breaks or invisible characters. */
export const cleanKey = (k: string) => k.replace(/[^\x21-\x7E]/g, '');
export const keyProblem = (k: string) => (cleanKey(k).length < 10 ? 'Dat lijkt geen volledige API-sleutel. Kopieer hem opnieuw in intervals.icu.' : undefined);

/** Where to call: the bridge's pass-through, or intervals.icu itself. */
export const intervalsBase = (bridge: string) => (bridge ? `${bridge.replace(/\/$/, '')}/intervals` : 'https://intervals.icu');

async function get<T>(base: string, key: string, path: string, f: Fetch): Promise<T> {
  let r: Response;
  try {
    r = await f(`${base}/api/v1/athlete/0${path}`, { headers: { Authorization: `Basic ${btoa(`API_KEY:${cleanKey(key)}`)}`, Accept: 'application/json' } });
  } catch { throw new Error('Kon intervals.icu niet bereiken. Controleer je verbinding.'); }
  if (r.status === 401 || r.status === 403) throw new Error('key');
  if (r.status === 429) throw new Error('intervals.icu is even druk bezet. Probeer zo opnieuw.');
  if (!r.ok) throw new Error(`intervals.icu gaf een fout (${r.status}).`);
  return r.json() as Promise<T>;
}

/** Check the key; returns the athlete's first name (or '' when intervals.icu does not give one). */
export async function testIntervals(base: string, key: string, f: Fetch = fetch): Promise<string> {
  const a = await get<{ name?: string; firstname?: string }>(base, key, '', f);
  return a.firstname ?? a.name?.split(' ')[0] ?? '';
}

export async function fetchIntervals(base: string, key: string, oldest: string, newest: string, f: Fetch = fetch) {
  const q = `?oldest=${oldest}&newest=${newest}`;
  const [acts, well] = await Promise.all([
    get<IntervalsActivity[]>(base, key, `/activities${q}`, f),
    get<IntervalsWellness[]>(base, key, `/wellness${q}`, f).catch(() => [] as IntervalsWellness[]), // recovery is a bonus
  ]);
  return { activities: (acts ?? []).map(fromIntervals).filter((a): a is Activity => !!a), wellness: wellnessFrom(well ?? []) };
}

/** One intervals.icu activity → a run (counted) or another sport (shown only). */
export function fromIntervals(a: IntervalsActivity): Activity | undefined {
  const date = a.start_date_local?.slice(0, 10);
  const secs = a.moving_time ?? a.elapsed_time ?? 0;
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || secs <= 0) return undefined;
  const type = (a.type ?? '').toUpperCase();
  const run = RUN.test(type);
  if (run && !(a.distance && a.distance > 0)) return undefined;
  return {
    date, km: r1((a.distance ?? 0) / 1000), minutes: Math.round(secs / 60),
    ...(a.average_heartrate ? { avgHr: Math.round(a.average_heartrate) } : {}),
    ...(a.max_heartrate ? { maxHr: Math.round(a.max_heartrate) } : {}),
    ...(run ? { trail: type.includes('TRAIL') } : { sport: type || 'OTHER' }),
    source: 'intervals', id: `i${a.id}`,
  };
}

/** Recovery per day (resting HR, HRV, sleep). */
export function wellnessFrom(list: IntervalsWellness[]): Record<string, Wellness> {
  const out: Record<string, Wellness> = {};
  for (const w of list) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(w.id ?? '')) continue;
    const d: Wellness = {
      rhr: w.restingHR ?? undefined, hrv: w.hrv ? Math.round(w.hrv) : undefined,
      sleepMin: w.sleepSecs ? Math.round(w.sleepSecs / 60) : undefined, sleepScore: w.sleepScore ?? undefined,
      stress: w.stress ?? undefined, steps: w.steps ?? undefined,
    };
    for (const k of Object.keys(d) as (keyof Wellness)[]) if (d[k] === undefined || d[k] === null) delete d[k];
    if (Object.keys(d).length) out[w.id] = d;
  }
  return out;
}

export const intervalsError = (e: unknown) =>
  e instanceof Error && e.message === 'key' ? 'intervals.icu weigert de sleutel. Maak een nieuwe aan (Settings › Developer Settings) en vul hem opnieuw in.' : e instanceof Error ? e.message : 'Ophalen mislukt.';
