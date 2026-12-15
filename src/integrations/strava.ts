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
    trail: a.sport_type === 'TrailRun', source: 'strava', id: String(a.id),
  };
}

/** Read the tokens the Worker put in the URL fragment after the consent screen. */
export function parseCallback(hash: string, expectedState: string | null): { tokens?: StravaTokens; error?: string } | undefined {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  if (!p.has('strava') && !p.has('strava_error')) return undefined;
  if (!expectedState || p.get('state') !== expectedState) return { error: 'De koppeling is verlopen of niet door jou gestart. Probeer opnieuw.' };
  const err = p.get('strava_error');
  if (err) return { error: err === 'denied' ? 'Je hebt de toegang geweigerd bij Strava.' : err === 'scope' ? 'Geef de app toegang tot je activiteiten (vinkje bij Strava).' : err === 'setup' ? 'Strava is nog niet ingesteld op de tussenserver. Gebruik “Zelf invullen” met je eigen Strava-sleutels.' : 'Strava gaf geen toegang. Probeer opnieuw.' };
  try {
    const b = p.get('strava')!.replace(/-/g, '+').replace(/_/g, '/');
    const t = JSON.parse(decodeURIComponent(escape(atob(b + '==='.slice((b.length + 3) % 4))))) as StravaTokens;
    if (!t.access_token || !t.refresh_token) return { error: 'Onvolledig antwoord van Strava.' };
    return { tokens: t };
  } catch { return { error: 'Onleesbaar antwoord van Strava.' }; }
}

/**
 * How the app talks to Strava: through the bridge Worker (secret on the server), or directly
 * with the person's own Strava app (client ID + secret kept only on this device).
 */
export type StravaApi = { worker: string } | { clientId: string; secret: string };
const STRAVA = 'https://www.strava.com';
export const asApi = (a: StravaApi | string): StravaApi => (typeof a === 'string' ? { worker: a } : a);

export function stravaApi(c: { stravaWorker: string; stravaClientId?: string; stravaSecret?: string }): StravaApi | undefined {
  if (c.stravaClientId && c.stravaSecret) return { clientId: c.stravaClientId, secret: c.stravaSecret };
  if (c.stravaWorker) return { worker: c.stravaWorker };
  return undefined;
}

export function loginUrl(api: StravaApi | string, state: string, redirect = ''): string {
  const a = asApi(api);
  if ('worker' in a) return `${a.worker}/login?state=${encodeURIComponent(state)}`;
  const q = new URLSearchParams({ client_id: a.clientId, redirect_uri: redirect, response_type: 'code', approval_prompt: 'auto', scope: 'read,activity:read_all', state });
  return `${STRAVA}/oauth/authorize?${q}`;
}

/** Form-encoded POST (a "simple" request: no CORS preflight). */
async function tokenCall(a: { clientId: string; secret: string }, body: Record<string, string>, f: typeof fetch) {
  return f(`${STRAVA}/oauth/token`, { method: 'POST', body: new URLSearchParams({ client_id: a.clientId, client_secret: a.secret, ...body }) });
}

/** Direct mode: the `?code=` Strava sent back → tokens. */
export async function exchangeCode(api: { clientId: string; secret: string }, search: string, expectedState: string | null, f: typeof fetch = fetch): Promise<{ tokens?: StravaTokens; error?: string } | undefined> {
  const p = new URLSearchParams(search.replace(/^\?/, ''));
  if (!p.has('code') && !p.has('error')) return undefined;
  if (!expectedState || p.get('state') !== expectedState) return undefined;
  if (p.get('error')) return { error: 'Je hebt de toegang geweigerd bij Strava.' };
  if (!(p.get('scope') ?? '').includes('activity:read')) return { error: 'Geef de app toegang tot je activiteiten (vinkje bij Strava).' };
  try {
    const r = await tokenCall(api, { code: p.get('code')!, grant_type: 'authorization_code' }, f);
    if (!r.ok) return { error: r.status === 400 || r.status === 401 ? 'Strava weigerde: controleer Client ID en Client Secret.' : 'Strava gaf geen toegang. Probeer opnieuw.' };
    const j = await r.json() as StravaTokens & { athlete?: { firstname?: string } };
    return { tokens: { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at, name: j.athlete?.firstname } };
  } catch { return { error: 'Kon Strava niet bereiken vanuit de browser. Gebruik dan de tussenserver (zie README).' }; }
}

/** A valid access token: refreshed when it (nearly) expired. */
export async function freshTokens(api: StravaApi | string, link: StravaLink, f: typeof fetch = fetch): Promise<StravaTokens> {
  if (link.expires_at * 1000 > Date.now() + 60_000) return link;
  const a = asApi(api);
  const r = 'worker' in a
    ? await f(`${a.worker}/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: link.refresh_token }) })
    : await tokenCall(a, { grant_type: 'refresh_token', refresh_token: link.refresh_token }, f);
  if (r.status === 400 || r.status === 401) throw new Error('relink');
  if (!r.ok) throw new Error('net');
  const t = await r.json() as StravaTokens;
  return { access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at, name: link.name };
}

/** Runs since `after` (unix seconds), all pages. */
export async function fetchRuns(api: StravaApi | string, token: string, after: number, f: typeof fetch = fetch): Promise<Activity[]> {
  const a = asApi(api);
  const out: Activity[] = [];
  for (let page = 1; page <= 10; page++) {
    // Direct: token as query parameter, so the browser sends a simple GET without preflight.
    const r = 'worker' in a
      ? await f(`${a.worker}/activities?after=${after}&page=${page}`, { headers: { Authorization: `Bearer ${token}` } })
      : await f(`${STRAVA}/api/v3/athlete/activities?after=${after}&page=${page}&per_page=100&access_token=${encodeURIComponent(token)}`);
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
