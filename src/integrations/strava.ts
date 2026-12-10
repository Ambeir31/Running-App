import { Activity } from '../domain/activities';

/** Strava, via the bridge Worker (server/strava-worker). Tokens stay in the person's profile. */
export interface StravaTokens { access_token: string; refresh_token: string; expires_at: number; name?: string }
export interface StravaLink extends StravaTokens { lastSync?: number; connectedAt: string }
export interface StravaActivity {
  id: number; sport_type: string; start_date_local: string; distance: number; moving_time: number; elapsed_time?: number;
  average_heartrate?: number; max_heartrate?: number; total_elevation_gain?: number;
}

/** Where the app keeps the state of a started Strava login (checked on return). */
export const STRAVA_STATE = 'running-app/strava-state';

const RUNS = new Set(['Run', 'TrailRun', 'VirtualRun']);

/** Strava activity → our Activity (runs only). start_date_local is local time written with a Z. */
export function fromStrava(a: StravaActivity): Activity | undefined {
  if (!RUNS.has(a.sport_type) || !(a.distance > 300) || !(a.moving_time > 60)) return undefined;
  return {
    date: a.start_date_local.slice(0, 10), km: Math.round(a.distance / 10) / 100, minutes: Math.round(a.moving_time / 6) / 10,
    avgHr: a.average_heartrate ? Math.round(a.average_heartrate) : undefined, maxHr: a.max_heartrate ? Math.round(a.max_heartrate) : undefined,
    trail: a.sport_type === 'TrailRun', source: 'strava',
  };
}

/** Read the tokens the Worker put in the URL fragment after the consent screen. */
export function parseCallback(hash: string, expectedState: string | null): { tokens?: StravaTokens; error?: string } | undefined {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  if (!p.has('strava') && !p.has('strava_error')) return undefined;
  if (!expectedState || p.get('state') !== expectedState) return { error: 'De koppeling is verlopen of niet door jou gestart. Probeer opnieuw.' };
  const err = p.get('strava_error');
  if (err) return { error: err === 'denied' ? 'Je hebt de toegang geweigerd bij Strava.' : err === 'scope' ? 'Geef de app toegang tot je activiteiten (vinkje bij Strava).' : 'Strava gaf geen toegang. Probeer opnieuw.' };
  try {
    const b = p.get('strava')!.replace(/-/g, '+').replace(/_/g, '/');
    const t = JSON.parse(decodeURIComponent(escape(atob(b + '==='.slice((b.length + 3) % 4))))) as StravaTokens;
    if (!t.access_token || !t.refresh_token) return { error: 'Onvolledig antwoord van Strava.' };
    return { tokens: t };
  } catch { return { error: 'Onleesbaar antwoord van Strava.' }; }
}

export const loginUrl = (worker: string, state: string) => `${worker}/login?state=${encodeURIComponent(state)}`;

/** A valid access token: refreshed through the Worker when it (nearly) expired. */
export async function freshTokens(worker: string, link: StravaLink, f: typeof fetch = fetch): Promise<StravaTokens> {
  if (link.expires_at * 1000 > Date.now() + 60_000) return link;
  const r = await f(`${worker}/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: link.refresh_token }) });
  if (r.status === 401) throw new Error('relink');
  if (!r.ok) throw new Error('net');
  return { ...(await r.json() as StravaTokens), name: link.name };
}

/** Runs since `after` (unix seconds), all pages. */
export async function fetchRuns(worker: string, token: string, after: number, f: typeof fetch = fetch): Promise<Activity[]> {
  const out: Activity[] = [];
  for (let page = 1; page <= 10; page++) {
    const r = await f(`${worker}/activities?after=${after}&page=${page}`, { headers: { Authorization: `Bearer ${token}` } });
    if (r.status === 401) throw new Error('relink');
    if (r.status === 429) throw new Error('rate');
    if (!r.ok) throw new Error('net');
    const list = await r.json() as StravaActivity[];
    out.push(...list.map(fromStrava).filter((a): a is Activity => !!a));
    if (list.length < 100) break;
  }
  return out;
}

export const stravaError = (e: unknown) => {
  const m = e instanceof Error ? e.message : '';
  return m === 'relink' ? 'Strava vraagt om opnieuw te koppelen.' : m === 'rate' ? 'Strava is even druk bezet (limiet). Probeer over 15 minuten opnieuw.' : 'Kon Strava niet bereiken. Controleer je verbinding.';
};
