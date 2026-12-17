import { Activity } from '../domain/activities';

/**
 * Garmin Connect through the bridge (server/strava-worker/src/garmin.ts). The bridge holds Garmin's
 * tokens and a 30-day mailbox; the app only has its own random key and empties the mailbox.
 */
/** Where the app goes after the Garmin sign-in (which leaves the app). */
export const LINK_RETURN = 'running-app/link-return';
export const GARMIN_STATE = 'running-app/garmin-state';
export interface GarminLink { key: string; connectedAt: string; lastSync?: number }
/** One day of recovery data from the watch. */
export interface Wellness { rhr?: number; hrv?: number; sleepMin?: number; sleepScore?: number; stress?: number; bodyBattery?: number; steps?: number }

export type GarminItem =
  | { t: 'activity'; id: string; type: string; start?: number; off?: number; dur?: number; dist?: number; hr?: number; maxHr?: number; kcal?: number; elev?: number; at: number }
  | { t: 'daily'; date: string; rhr?: number; steps?: number; stress?: number; bb?: number; at: number }
  | { t: 'sleep'; date: string; dur?: number; score?: number; at: number }
  | { t: 'hrv'; date: string; avg?: number; at: number };

export const garminLoginUrl = (worker: string, state: string) => `${worker.replace(/\/$/, '')}/garmin/login?state=${encodeURIComponent(state)}`;

/** Read the app key the bridge put in the URL fragment after Garmin's consent screen. */
export function parseGarminCallback(hash: string, expectedState: string | null): { key?: string; error?: string } | undefined {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  if (!p.has('garmin') && !p.has('garmin_error')) return undefined;
  if (!expectedState || p.get('state') !== expectedState) return { error: 'Deze koppeling is verlopen. Probeer opnieuw.' };
  const err = p.get('garmin_error');
  if (err) return { error: { setup: 'Garmin is nog niet ingesteld op de tussenserver (zie README).', denied: 'Je hebt de toegang bij Garmin geweigerd.', expired: 'Het koppelen duurde te lang. Probeer opnieuw.' }[err] ?? 'Koppelen met Garmin mislukt.' };
  const key = p.get('garmin') ?? '';
  return /^[\w-]{20,}$/.test(key) ? { key } : { error: 'Koppelen met Garmin mislukt.' };
}

export async function fetchGarmin(worker: string, key: string, after: number, f: typeof fetch = fetch): Promise<{ items: GarminItem[]; now: number }> {
  const r = await f(`${worker.replace(/\/$/, '')}/garmin/data?after=${after}`, { headers: { Authorization: `Bearer ${key}` } });
  if (r.status === 401) throw new Error('relink');
  if (!r.ok) throw new Error('net');
  return r.json() as Promise<{ items: GarminItem[]; now: number }>;
}
export const unlinkGarmin = (worker: string, key: string, f: typeof fetch = fetch) =>
  f(`${worker.replace(/\/$/, '')}/garmin/unlink`, { method: 'POST', headers: { Authorization: `Bearer ${key}` } }).catch(() => undefined);

const RUN = /RUN/; // RUNNING, TRAIL_RUNNING, TREADMILL_RUNNING, TRACK_RUNNING, ULTRA_RUN, VIRTUAL_RUN…
/** Dutch name of a Garmin activity type (CYCLING → Fietsen). */
export function sportName(type: string): string {
  const t = type.toUpperCase();
  if (RUN.test(t)) return t.includes('TRAIL') ? 'Traillopen' : 'Lopen';
  const map: [RegExp, string][] = [[/CYCL|BIK|RIDE/, 'Fietsen'], [/SWIM/, 'Zwemmen'], [/STRENGTH|WEIGHT/, 'Krachttraining'], [/WALK/, 'Wandelen'], [/HIK/, 'Wandeltocht'],
    [/YOGA|PILATES/, 'Yoga'], [/ROW/, 'Roeien'], [/ELLIPTICAL|CARDIO|HIIT/, 'Cardio'], [/SKI/, 'Skiën'], [/SOCCER|FOOTBALL/, 'Voetbal'], [/TENNIS|PADEL/, 'Tennis']];
  return map.find(([r]) => r.test(t))?.[1] ?? 'Sport';
}

/** Garmin items → runs/other activities (for the level and auto-logging) and recovery per day. */
export function fromGarmin(items: GarminItem[]): { activities: Activity[]; wellness: Record<string, Wellness> } {
  const activities: Activity[] = [];
  const wellness: Record<string, Wellness> = {};
  const day = (d: string) => (wellness[d] ??= {});
  for (const x of items) {
    if (x.t === 'activity') {
      if (!x.start || !x.dur) continue;
      const date = new Date((x.start + (x.off ?? 0)) * 1000).toISOString().slice(0, 10);
      const run = RUN.test(x.type.toUpperCase());
      activities.push({
        date, km: Math.round((x.dist ?? 0) / 10) / 100, minutes: Math.round(x.dur / 6) / 10, avgHr: x.hr ? Math.round(x.hr) : undefined, maxHr: x.maxHr,
        trail: /TRAIL/i.test(x.type), source: 'garmin', id: `g${x.id}`, ...(run ? {} : { sport: x.type }),
      });
    } else if (x.t === 'daily') Object.assign(day(x.date), { rhr: x.rhr, steps: x.steps, stress: x.stress && x.stress > 0 ? x.stress : undefined, bodyBattery: x.bb });
    else if (x.t === 'sleep') Object.assign(day(x.date), { sleepMin: x.dur ? Math.round(x.dur / 60) : undefined, sleepScore: x.score });
    else if (x.t === 'hrv') Object.assign(day(x.date), { hrv: x.avg });
  }
  for (const w of Object.values(wellness)) for (const k of Object.keys(w) as (keyof Wellness)[]) if (w[k] === undefined) delete w[k];
  return { activities, wellness };
}

/** Newest recovery numbers (each from the latest day that has it). */
export function latestWellness(w: Record<string, Wellness> | undefined): (Wellness & { date?: string }) | undefined {
  if (!w) return undefined;
  const days = Object.keys(w).sort().reverse();
  if (!days.length) return undefined;
  const pick = <K extends keyof Wellness>(k: K) => days.map((d) => w[d][k]).find((v) => v !== undefined);
  return { date: days[0], rhr: pick('rhr'), hrv: pick('hrv'), sleepMin: pick('sleepMin'), sleepScore: pick('sleepScore'), stress: pick('stress'), bodyBattery: pick('bodyBattery'), steps: pick('steps') };
}
