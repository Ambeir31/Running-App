/**
 * Bridge for the Running Coach web app (Strava + agenda links).
 * The app has no server, but Strava only hands out tokens with a client secret, and iCloud does not
 * let a browser read a shared calendar. This Worker does exactly five things:
 *   GET  /login?state=…         → redirect to Strava's consent screen
 *   GET  /callback?code&state   → swap the code for tokens, send them back to the app (URL fragment)
 *   POST /refresh {refresh_token} → new access token
 *   GET  /activities?after=…&page=… (Bearer token) → the person's activities, trimmed
 *   GET  /ics?url=…             → a calendar link (iCloud, Google, Outlook only), passed through
 * It stores nothing: tokens and calendars live only in the person's browser.
 * The Strava part only works when STRAVA_CLIENT_ID and STRAVA_CLIENT_SECRET are set; /ics needs nothing.
 */
export interface Env { STRAVA_CLIENT_ID?: string; STRAVA_CLIENT_SECRET?: string; APP_URL: string }

/** Calendar hosts /ics may read, so the bridge is not an open proxy. */
const ICS_HOSTS = [/^p\d+-caldav\.icloud\.com$/, /^caldav\.icloud\.com$/, /^calendar\.google\.com$/, /^outlook\.(office365|office|live)\.com$/];
export const icsAllowed = (u: URL) => u.protocol === 'https:' && ICS_HOSTS.some((r) => r.test(u.hostname));
const MAX_ICS = 8_000_000;

const STRAVA = 'https://www.strava.com';
type Fetch = typeof fetch;

const cors = (env: Env) => ({
  'Access-Control-Allow-Origin': new URL(env.APP_URL).origin,
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
  Vary: 'Origin',
});
const json = (env: Env, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...cors(env) } });
const b64url = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const safeState = (s: string | null) => (s && /^[A-Za-z0-9_-]{8,64}$/.test(s) ? s : '');

/** Only the token fields the app needs. */
const tokens = (t: { access_token: string; refresh_token: string; expires_at: number; athlete?: { firstname?: string } }) =>
  ({ access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at, ...(t.athlete ? { name: t.athlete.firstname ?? '' } : {}) });

export async function handle(req: Request, env: Env, f: Fetch = fetch): Promise<Response> {
  const url = new URL(req.url);
  const back = env.APP_URL.replace(/\/$/, '') + '/koppeling';
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env) });

  if (url.pathname === '/ics' && req.method === 'GET') {
    let target: URL;
    try { target = new URL((url.searchParams.get('url') ?? '').trim().replace(/^webcal:\/\//i, 'https://')); } catch { return json(env, { error: 'ongeldige link' }, 400); }
    if (!icsAllowed(target)) return json(env, { error: 'Alleen agenda-links van iCloud, Google of Outlook.' }, 400);
    const r = await f(target.toString(), { headers: { Accept: 'text/calendar, text/plain;q=0.5' }, redirect: 'follow' });
    if (r.url && !icsAllowed(new URL(r.url))) return json(env, { error: 'onverwachte doorverwijzing' }, 502);
    if (!r.ok) return json(env, { error: 'agenda', status: r.status }, r.status === 404 || r.status === 403 ? 404 : 502);
    const text = await r.text();
    if (text.length > MAX_ICS) return json(env, { error: 'agenda te groot' }, 413);
    if (!text.includes('BEGIN:VCALENDAR')) return json(env, { error: 'geen agenda' }, 422);
    return new Response(text, { status: 200, headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-store', ...cors(env) } });
  }

  const stravaReady = !!env.STRAVA_CLIENT_ID && !!env.STRAVA_CLIENT_SECRET;
  if (!stravaReady && ['/login', '/callback', '/refresh', '/activities'].includes(url.pathname)) {
    if (url.pathname === '/login' || url.pathname === '/callback') return Response.redirect(`${back}#strava_error=setup&state=${safeState(url.searchParams.get('state'))}`, 302);
    return json(env, { error: 'Strava is nog niet ingesteld op de tussenserver.' }, 503);
  }

  if (url.pathname === '/status' && req.method === 'GET') return json(env, { strava: stravaReady, agenda: true });

  if (url.pathname === '/login' && req.method === 'GET') {
    const auth = new URL(`${STRAVA}/oauth/authorize`);
    auth.searchParams.set('client_id', env.STRAVA_CLIENT_ID!);
    auth.searchParams.set('redirect_uri', `${url.origin}/callback`);
    auth.searchParams.set('response_type', 'code');
    auth.searchParams.set('approval_prompt', 'auto');
    auth.searchParams.set('scope', 'read,activity:read_all');
    auth.searchParams.set('state', safeState(url.searchParams.get('state')));
    return Response.redirect(auth.toString(), 302);
  }

  if (url.pathname === '/callback' && req.method === 'GET') {
    const state = safeState(url.searchParams.get('state'));
    const code = url.searchParams.get('code');
    const scope = url.searchParams.get('scope') ?? '';
    if (!code || url.searchParams.get('error')) return Response.redirect(`${back}#strava_error=denied&state=${state}`, 302);
    if (!scope.includes('activity:read')) return Response.redirect(`${back}#strava_error=scope&state=${state}`, 302);
    const r = await f(`${STRAVA}/oauth/token`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: env.STRAVA_CLIENT_ID, client_secret: env.STRAVA_CLIENT_SECRET, code, grant_type: 'authorization_code' }),
    });
    if (!r.ok) return Response.redirect(`${back}#strava_error=token&state=${state}`, 302);
    const t = await r.json() as Parameters<typeof tokens>[0];
    return Response.redirect(`${back}#strava=${b64url(JSON.stringify(tokens(t)))}&state=${state}`, 302);
  }

  if (url.pathname === '/refresh' && req.method === 'POST') {
    const body = await req.json().catch(() => ({})) as { refresh_token?: string };
    if (!body.refresh_token) return json(env, { error: 'refresh_token ontbreekt' }, 400);
    const r = await f(`${STRAVA}/oauth/token`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: env.STRAVA_CLIENT_ID, client_secret: env.STRAVA_CLIENT_SECRET, refresh_token: body.refresh_token, grant_type: 'refresh_token' }),
    });
    if (!r.ok) return json(env, { error: 'refresh mislukt' }, r.status === 400 || r.status === 401 ? 401 : 502);
    return json(env, tokens(await r.json() as Parameters<typeof tokens>[0]));
  }

  if (url.pathname === '/activities' && req.method === 'GET') {
    const auth = req.headers.get('Authorization') ?? '';
    if (!/^Bearer [\w.-]+$/.test(auth)) return json(env, { error: 'geen token' }, 401);
    const after = Math.max(0, parseInt(url.searchParams.get('after') ?? '0', 10) || 0);
    const page = Math.min(20, Math.max(1, parseInt(url.searchParams.get('page') ?? '1', 10) || 1));
    const r = await f(`${STRAVA}/api/v3/athlete/activities?after=${after}&page=${page}&per_page=100`, { headers: { Authorization: auth } });
    if (!r.ok) return json(env, { error: 'strava', status: r.status }, r.status === 401 ? 401 : r.status === 429 ? 429 : 502);
    const list = await r.json() as Record<string, unknown>[];
    // Trim to what the app uses (no GPS track, no names of others).
    return json(env, list.map((a) => ({
      id: a.id, sport_type: a.sport_type ?? a.type, start_date_local: a.start_date_local, distance: a.distance,
      moving_time: a.moving_time, elapsed_time: a.elapsed_time, average_heartrate: a.average_heartrate, max_heartrate: a.max_heartrate,
      total_elevation_gain: a.total_elevation_gain,
    })));
  }
  return json(env, { error: 'niet gevonden' }, 404);
}

export default { fetch: (req: Request, env: Env) => handle(req, env) };
