/**
 * Garmin Connect (official Garmin Connect Developer Program) for the Running Coach web app.
 *
 * Garmin does not let an app ask for data whenever it likes: after the person agrees, Garmin *pushes*
 * every new activity, daily summary, sleep and HRV value to a fixed address of ours. So unlike Strava
 * this part keeps a small mailbox per person (Cloudflare KV, 30 days), which the app empties:
 *   GET  /garmin/login?state=…        → Garmin's consent screen (OAuth 2.0 with PKCE)
 *   GET  /garmin/callback?code&state  → tokens stay here; the app gets its own random key (URL fragment)
 *   POST /garmin/push[/<GARMIN_PUSH_KEY>] → Garmin delivers data (push) or a link to it (ping)
 *   GET  /garmin/data?after=<ms>      (Bearer app key) → what arrived since then, trimmed
 *   POST /garmin/unlink               (Bearer app key) → disconnect at Garmin and delete everything
 * Garmin's addresses can be changed with GARMIN_AUTH_URL / GARMIN_TOKEN_URL / GARMIN_API if the
 * developer portal lists other ones for your app.
 */

/** Minimal KV interface (Cloudflare KVNamespace). */
export interface KV {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, opts?: { expirationTtl?: number; metadata?: unknown }): Promise<void>;
  delete(key: string): Promise<void>;
  list<M = unknown>(opts: { prefix: string; cursor?: string; limit?: number }): Promise<{ keys: { name: string; metadata?: M }[]; list_complete: boolean; cursor?: string }>;
}
export interface GarminEnv {
  APP_URL: string;
  GARMIN_CLIENT_ID?: string; GARMIN_CLIENT_SECRET?: string; GARMIN_PUSH_KEY?: string;
  GARMIN_AUTH_URL?: string; GARMIN_TOKEN_URL?: string; GARMIN_API?: string;
  GARMIN?: KV;
}
type Fetch = typeof fetch;
type User = { access: string; refresh: string; expiresAt: number; app: string };

const DAY = 86400;
const KEEP = 30 * DAY; // mailbox: data waits at most 30 days for the app
const auth = (e: GarminEnv) => e.GARMIN_AUTH_URL ?? 'https://connect.garmin.com/oauth2Confirm';
const tokenUrl = (e: GarminEnv) => e.GARMIN_TOKEN_URL ?? 'https://diauth.garmin.com/di-oauth2-service/oauth/token';
const api = (e: GarminEnv) => (e.GARMIN_API ?? 'https://apis.garmin.com').replace(/\/$/, '');
export const garminReady = (e: GarminEnv) => !!e.GARMIN_CLIENT_ID && !!e.GARMIN_CLIENT_SECRET && !!e.GARMIN;

const b64url = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = (n = 32) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return b64url(a); };
const sha = async (s: string) => b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const safeState = (s: string | null) => (s && /^[A-Za-z0-9_-]{8,64}$/.test(s) ? s : '');
const pad = (n: number) => String(n).padStart(13, '0');

/** Only what the app uses (fits KV metadata, max 1 KB): no GPS, no device serials. */
export function trim(kind: string, x: Record<string, unknown>): Record<string, unknown> | undefined {
  const n = (k: string) => (typeof x[k] === 'number' ? (x[k] as number) : undefined);
  if (kind === 'activities' || kind === 'manuallyUpdatedActivities') return {
    t: 'activity', id: String(x.summaryId ?? x.activityId ?? ''), type: String(x.activityType ?? ''),
    start: n('startTimeInSeconds'), off: n('startTimeOffsetInSeconds'), dur: n('durationInSeconds'), dist: n('distanceInMeters'),
    hr: n('averageHeartRateInBeatsPerMinute'), maxHr: n('maxHeartRateInBeatsPerMinute'), kcal: n('activeKilocalories'), elev: n('totalElevationGainInMeters'),
  };
  if (kind === 'dailies') return { t: 'daily', date: x.calendarDate, rhr: n('restingHeartRateInBeatsPerMinute'), steps: n('steps'), stress: n('averageStressLevel'), bb: n('bodyBatteryChargedValue') };
  if (kind === 'sleeps') return { t: 'sleep', date: x.calendarDate, dur: n('durationInSeconds'), score: (x.overallSleepScore as { value?: number } | undefined)?.value };
  if (kind === 'hrv') return { t: 'hrv', date: x.calendarDate, avg: n('lastNightAvg') };
  return undefined;
}

async function freshUser(e: GarminEnv, uid: string, f: Fetch): Promise<User | undefined> {
  const raw = await e.GARMIN!.get(`user:${uid}`);
  if (!raw) return undefined;
  const u = JSON.parse(raw) as User;
  if (u.expiresAt > Date.now() + 60_000) return u;
  const r = await f(tokenUrl(e), {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', client_id: e.GARMIN_CLIENT_ID!, client_secret: e.GARMIN_CLIENT_SECRET!, refresh_token: u.refresh }),
  });
  if (!r.ok) return undefined;
  const t = await r.json() as { access_token: string; refresh_token?: string; expires_in: number };
  const next = { ...u, access: t.access_token, refresh: t.refresh_token ?? u.refresh, expiresAt: Date.now() + t.expires_in * 1000 };
  await e.GARMIN!.put(`user:${uid}`, JSON.stringify(next));
  return next;
}

async function store(e: GarminEnv, uid: string, kind: string, items: Record<string, unknown>[]) {
  const now = Date.now();
  await Promise.all(items.map((x, i) => {
    const m = trim(kind, x);
    if (!m) return undefined;
    const id = String(m.id || m.date || i);
    return e.GARMIN!.put(`d:${uid}:${pad(now)}:${m.t}:${id}`, '', { expirationTtl: KEEP, metadata: { ...m, at: now } });
  }));
}

async function forget(e: GarminEnv, uid: string) {
  const raw = await e.GARMIN!.get(`user:${uid}`);
  if (raw) await e.GARMIN!.delete(`app:${(JSON.parse(raw) as User).app}`);
  await e.GARMIN!.delete(`user:${uid}`);
  let cursor: string | undefined;
  do {
    const l = await e.GARMIN!.list({ prefix: `d:${uid}:`, cursor });
    await Promise.all(l.keys.map((k) => e.GARMIN!.delete(k.name)));
    cursor = l.list_complete ? undefined : l.cursor;
  } while (cursor);
}

async function userOf(e: GarminEnv, req: Request): Promise<string | undefined> {
  const m = /^Bearer ([\w-]{20,})$/.exec(req.headers.get('Authorization') ?? '');
  return m ? (await e.GARMIN!.get(`app:${await sha(m[1])}`)) ?? undefined : undefined;
}

export async function handleGarmin(req: Request, e: GarminEnv, f: Fetch, json: (b: unknown, s?: number) => Response): Promise<Response> {
  const url = new URL(req.url);
  const back = e.APP_URL.replace(/\/$/, '') + '/koppeling';
  const state = safeState(url.searchParams.get('state'));
  const path = url.pathname.replace(/^\/garmin/, '');

  if (!garminReady(e)) {
    if (path === '/login' || path === '/callback') return Response.redirect(`${back}#garmin_error=setup&state=${state}`, 302);
    return json({ error: 'Garmin is nog niet ingesteld op de tussenserver.' }, 503);
  }
  const kv = e.GARMIN!;

  if (path === '/login' && req.method === 'GET') {
    const verifier = random(48);
    await kv.put(`pkce:${state}`, verifier, { expirationTtl: 900 });
    const to = new URL(auth(e));
    to.searchParams.set('client_id', e.GARMIN_CLIENT_ID!);
    to.searchParams.set('response_type', 'code');
    to.searchParams.set('code_challenge', await sha(verifier));
    to.searchParams.set('code_challenge_method', 'S256');
    to.searchParams.set('redirect_uri', `${url.origin}/garmin/callback`);
    to.searchParams.set('state', state);
    return Response.redirect(to.toString(), 302);
  }

  if (path === '/callback' && req.method === 'GET') {
    const code = url.searchParams.get('code');
    const verifier = state ? await kv.get(`pkce:${state}`) : null;
    if (!code || url.searchParams.get('error')) return Response.redirect(`${back}#garmin_error=denied&state=${state}`, 302);
    if (!verifier) return Response.redirect(`${back}#garmin_error=expired&state=${state}`, 302);
    await kv.delete(`pkce:${state}`);
    const r = await f(tokenUrl(e), {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', client_id: e.GARMIN_CLIENT_ID!, client_secret: e.GARMIN_CLIENT_SECRET!, code, code_verifier: verifier, redirect_uri: `${url.origin}/garmin/callback` }),
    });
    if (!r.ok) return Response.redirect(`${back}#garmin_error=token&state=${state}`, 302);
    const t = await r.json() as { access_token: string; refresh_token: string; expires_in: number };
    const who = await f(`${api(e)}/wellness-api/rest/user/id`, { headers: { Authorization: `Bearer ${t.access_token}` } });
    const uid = who.ok ? String(((await who.json()) as { userId?: string }).userId ?? '') : '';
    if (!uid) return Response.redirect(`${back}#garmin_error=token&state=${state}`, 302);
    const appKey = random(32);
    const old = await kv.get(`user:${uid}`);
    if (old) await kv.delete(`app:${(JSON.parse(old) as User).app}`);
    const app = await sha(appKey);
    await kv.put(`user:${uid}`, JSON.stringify({ access: t.access_token, refresh: t.refresh_token, expiresAt: Date.now() + t.expires_in * 1000, app }));
    await kv.put(`app:${app}`, uid);
    // Ask Garmin to send the last 30 days once (it arrives through /push a little later).
    const end = Math.floor(Date.now() / 1000);
    await Promise.allSettled(['activities', 'dailies', 'sleeps', 'hrv'].map((k) =>
      f(`${api(e)}/wellness-api/rest/backfill/${k}?summaryStartTimeInSeconds=${end - KEEP}&summaryEndTimeInSeconds=${end}`, { headers: { Authorization: `Bearer ${t.access_token}` } })));
    return Response.redirect(`${back}#garmin=${appKey}&state=${state}`, 302);
  }

  if (path.startsWith('/push') && req.method === 'POST') {
    if (e.GARMIN_PUSH_KEY && path !== `/push/${e.GARMIN_PUSH_KEY}`) return json({ error: 'niet gevonden' }, 404);
    const body = await req.json().catch(() => ({})) as Record<string, Record<string, unknown>[]>;
    for (const [kind, list] of Object.entries(body)) {
      if (!Array.isArray(list)) continue;
      for (const x of list) {
        const uid = String(x.userId ?? '');
        if (!uid || !(await kv.get(`user:${uid}`))) continue; // only people who linked through this app
        if (kind === 'deregistrations') { await forget(e, uid); continue; }
        if (typeof x.callbackURL === 'string') { // ping: fetch the data from the link Garmin gave
          if (!x.callbackURL.startsWith(api(e) + '/')) continue;
          const u = await freshUser(e, uid, f);
          const r = u ? await f(x.callbackURL, { headers: { Authorization: `Bearer ${u.access}` } }) : undefined;
          if (r?.ok) await store(e, uid, kind, await r.json() as Record<string, unknown>[]);
          continue;
        }
        await store(e, uid, kind, [x]);
      }
    }
    return json({ ok: true }); // always answer 200 quickly, or Garmin retries
  }

  if (path === '/data' && req.method === 'GET') {
    const uid = await userOf(e, req);
    if (!uid) return json({ error: 'opnieuw koppelen' }, 401);
    const after = Math.max(0, parseInt(url.searchParams.get('after') ?? '0', 10) || 0);
    const out: unknown[] = [];
    let cursor: string | undefined;
    do {
      const l = await kv.list<Record<string, unknown> & { at: number }>({ prefix: `d:${uid}:`, cursor });
      for (const k of l.keys) if (k.metadata && k.metadata.at > after) out.push(k.metadata);
      cursor = l.list_complete ? undefined : l.cursor;
    } while (cursor && out.length < 5000);
    return json({ items: out, now: Date.now() });
  }

  if (path === '/unlink' && req.method === 'POST') {
    const uid = await userOf(e, req);
    if (!uid) return json({ ok: true });
    const u = await freshUser(e, uid, f);
    if (u) await f(`${api(e)}/wellness-api/rest/user/registration`, { method: 'DELETE', headers: { Authorization: `Bearer ${u.access}` } }).catch(() => undefined);
    await forget(e, uid);
    return json({ ok: true });
  }
  return json({ error: 'niet gevonden' }, 404);
}
