import { KV } from './garmin';
import { handle } from './index';

function memKV(): KV & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    get: async (k) => map.get(k) ?? null,
    put: async (k, v) => { map.set(k, v); },
    delete: async (k) => { map.delete(k); },
    list: async ({ prefix }) => ({ keys: [...map.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }),
  };
}
const W = 'https://bridge.example.workers.dev';
const mk = () => ({ APP_URL: 'https://ambeir31.github.io/Running-App', DATA: memKV() });
const post = (path: string, body: unknown, token?: string, method = 'POST') =>
  new Request(`${W}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });

describe('bridge', () => {
  it('reports what is set up and only answers the app', async () => {
    const r = await handle(new Request(`${W}/status`), mk());
    expect(await r.json()).toEqual({ accounts: true, strava: false, garmin: false });
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe('https://ambeir31.github.io');
  });
});

describe('accounts', () => {
  it('registers, stores the profile and finds it back on another device', async () => {
    const env = mk();
    const reg = await handle(post('/account/register', { user: 'Sam@Mail.be', pass: 'geheim123' }), env);
    expect(reg.status).toBe(201);
    const { token, user } = await reg.json() as { token: string; user: string };
    expect(user).toBe('sam@mail.be');
    // The password is not stored as such.
    expect([...env.DATA.map.values()].join()).not.toContain('geheim123');

    const put = await handle(post('/account/data', { data: { name: 'Sam', goal: 1 }, base: 0 }, token, 'PUT'), env);
    const { updatedAt } = await put.json() as { updatedAt: number };
    expect(updatedAt).toBeGreaterThan(0);

    // Other device: log in, get the same data.
    const login = await handle(post('/account/login', { user: 'sam@mail.be', pass: 'geheim123' }), env);
    const t2 = (await login.json() as { token: string }).token;
    expect(t2).not.toBe(token);
    const got = await (await handle(new Request(`${W}/account/data`, { headers: { Authorization: `Bearer ${t2}` } }), env)).json();
    expect(got).toEqual({ updatedAt, data: { name: 'Sam', goal: 1 } });

    // The first device saves on an old version: conflict with the newer copy, nothing overwritten.
    await handle(post('/account/data', { data: { name: 'Sam', goal: 2 }, base: updatedAt }, t2, 'PUT'), env);
    const c = await handle(post('/account/data', { data: { name: 'Sam', goal: 3 }, base: updatedAt }, token, 'PUT'), env);
    expect(c.status).toBe(409);
    expect((await c.json() as { data: { goal: number } }).data.goal).toBe(2);
  });

  it('refuses taken names, wrong passwords, short passwords and unknown tokens', async () => {
    const env = mk();
    await handle(post('/account/register', { user: 'sam', pass: 'geheim123' }), env);
    expect((await handle(post('/account/register', { user: 'SAM', pass: 'anders123' }), env)).status).toBe(409);
    expect((await handle(post('/account/register', { user: 'lien', pass: 'kort' }), env)).status).toBe(400);
    expect((await handle(post('/account/login', { user: 'sam', pass: 'fout12345' }), env)).status).toBe(401);
    expect((await handle(post('/account/login', { user: 'niemand', pass: 'fout12345' }), env)).status).toBe(401);
    expect((await handle(new Request(`${W}/account/data`, { headers: { Authorization: `Bearer ${'x'.repeat(43)}` } }), env)).status).toBe(401);
  });

  it('locks after 10 wrong tries', async () => {
    const env = mk();
    await handle(post('/account/register', { user: 'sam', pass: 'geheim123' }), env);
    for (let i = 0; i < 10; i++) await handle(post('/account/login', { user: 'sam', pass: 'fout12345' }), env);
    expect((await handle(post('/account/login', { user: 'sam', pass: 'geheim123' }), env)).status).toBe(429);
  });

  it('logs out, changes the password and deletes everything', async () => {
    const env = mk();
    const { token } = await (await handle(post('/account/register', { user: 'sam', pass: 'geheim123' }), env)).json() as { token: string };
    await handle(post('/account/data', { data: { a: 1 }, base: 0 }, token, 'PUT'), env);
    expect((await handle(post('/account/password', { pass: 'geheim123', next: 'nieuw12345' }, token), env)).status).toBe(200);
    expect((await handle(post('/account/login', { user: 'sam', pass: 'nieuw12345' }), env)).status).toBe(200);
    expect((await handle(post('/account/delete', { pass: 'fout' }, token), env)).status).toBe(401);
    expect((await handle(post('/account/delete', { pass: 'nieuw12345' }, token), env)).status).toBe(200);
    expect([...env.DATA.map.keys()].filter((k) => !k.startsWith('sess:') && !k.startsWith('fail:'))).toEqual([]);
    expect((await handle(post('/account/login', { user: 'sam', pass: 'nieuw12345' }), env)).status).toBe(401);
  });
});


const senv = { STRAVA_CLIENT_ID: '123', STRAVA_CLIENT_SECRET: 'geheim', APP_URL: 'https://ambeir31.github.io/Running-App' };
const SW = 'https://running-coach-strava.example.workers.dev';
const sok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

describe('Strava worker', () => {
  it('sends the person to Strava with the right scope and state', async () => {
    const r = await handle(new Request(`${SW}/login?state=abcDEF123`), senv);
    expect(r.status).toBe(302);
    const to = new URL(r.headers.get('Location')!);
    expect(to.origin + to.pathname).toBe('https://www.strava.com/oauth/authorize');
    expect(to.searchParams.get('redirect_uri')).toBe(`${SW}/callback`);
    expect(to.searchParams.get('scope')).toBe('read,activity:read_all');
    expect(to.searchParams.get('state')).toBe('abcDEF123');
  });

  it('swaps the code for tokens (secret only server-side) and returns them in the fragment', async () => {
    const f = jest.fn().mockResolvedValue(sok({ access_token: 'acc', refresh_token: 'ref', expires_at: 1900000000, athlete: { firstname: 'Sam', lastname: 'X' } }));
    const r = await handle(new Request(`${SW}/callback?code=c0de&state=abcDEF123&scope=read,activity:read_all`), senv, f);
    const sent = JSON.parse(f.mock.calls[0][1].body);
    expect(sent).toMatchObject({ client_secret: 'geheim', code: 'c0de', grant_type: 'authorization_code' });
    const loc = r.headers.get('Location')!;
    expect(loc.startsWith('https://ambeir31.github.io/Running-App/koppeling#strava=')).toBe(true);
    const data = loc.split('#strava=')[1].split('&')[0];
    const back = JSON.parse(decodeURIComponent(escape(atob(data.replace(/-/g, '+').replace(/_/g, '/')))));
    expect(back).toEqual({ access_token: 'acc', refresh_token: 'ref', expires_at: 1900000000, name: 'Sam' });
    expect(loc).not.toContain('geheim');
  });

  it('reports a refusal or a missing activity scope', async () => {
    const denied = await handle(new Request(`${SW}/callback?error=access_denied&state=abcDEF123`), senv);
    expect(denied.headers.get('Location')).toContain('#strava_error=denied');
    const scope = await handle(new Request(`${SW}/callback?code=x&state=abcDEF123&scope=read`), senv);
    expect(scope.headers.get('Location')).toContain('#strava_error=scope');
  });

  it('refreshes tokens and proxies trimmed activities with CORS for the app only', async () => {
    const f = jest.fn()
      .mockResolvedValueOnce(sok({ access_token: 'new', refresh_token: 'ref2', expires_at: 2 }))
      .mockResolvedValueOnce(sok([{ id: 1, sport_type: 'Run', start_date_local: '2026-12-08T07:30:00Z', distance: 10020, moving_time: 3300, elapsed_time: 3400, average_heartrate: 148, max_heartrate: 165, map: { polyline: 'xyz' }, name: 'Ochtendloop' }]));
    const r1 = await handle(new Request(`${SW}/refresh`, { method: 'POST', body: JSON.stringify({ refresh_token: 'ref' }) }), senv, f);
    expect(await r1.json()).toEqual({ access_token: 'new', refresh_token: 'ref2', expires_at: 2 });
    expect(r1.headers.get('Access-Control-Allow-Origin')).toBe('https://ambeir31.github.io');
    const r2 = await handle(new Request(`${SW}/activities?after=100&page=1`, { headers: { Authorization: 'Bearer new' } }), senv, f);
    expect(f.mock.calls[1][0]).toBe('https://www.strava.com/api/v3/athlete/activities?after=100&page=1&per_page=100');
    const list = await r2.json();
    expect(list[0]).toMatchObject({ sport_type: 'Run', distance: 10020, average_heartrate: 148 });
    expect(list[0].map).toBeUndefined();
    expect(list[0].name).toBeUndefined();
    const none = await handle(new Request(`${SW}/activities`), senv, f);
    expect(none.status).toBe(401);
  });
});

describe('without Strava settings', () => {
  it('Strava routes say they are not set up', async () => {
    const bare = { APP_URL: senv.APP_URL };
    const login = await handle(new Request(`${SW}/login?state=abcDEF123`), bare);
    expect(login.headers.get('Location')).toContain('#strava_error=setup');
    expect((await handle(new Request(`${SW}/refresh`, { method: 'POST', body: '{}' }), bare)).status).toBe(503);
    expect(await (await handle(new Request(`${SW}/status`), bare)).json()).toEqual({ accounts: false, strava: false, garmin: false });
  });
});

describe('intervals.icu pass-through', () => {
  const ienv = { APP_URL: 'https://ambeir31.github.io/Running-App' };
  const I = 'https://bridge.example.workers.dev/intervals';
  const auth = { Authorization: `Basic ${btoa('API_KEY:abc123def')}` };
  it('passes only the read calls on, with the key, and adds CORS', async () => {
    const f = jest.fn(async () => new Response('[{"id":1}]', { status: 200 }));
    const r = await handle(new Request(`${I}/api/v1/athlete/0/activities?oldest=2026-12-01&newest=2026-12-18&x=1`, { headers: auth }), ienv, f as unknown as typeof fetch);
    expect(r.status).toBe(200);
    expect(await r.text()).toBe('[{"id":1}]');
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe('https://ambeir31.github.io');
    const [u, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(u).toBe('https://intervals.icu/api/v1/athlete/0/activities?oldest=2026-12-01&newest=2026-12-18');
    expect((init.headers as Record<string, string>).Authorization).toBe(auth.Authorization);
  });
  it('refuses other paths, other athletes, writes and calls without a key', async () => {
    const f = jest.fn();
    expect((await handle(new Request(`${I}/api/v1/athlete/i123/activities`, { headers: auth }), ienv, f)).status).toBe(404);
    expect((await handle(new Request(`${I}/api/v1/athlete/0/events`, { headers: auth }), ienv, f)).status).toBe(404);
    expect((await handle(new Request(`${I}/api/v1/athlete/0/activities`, { method: 'POST', headers: auth }), ienv, f)).status).toBe(404);
    expect((await handle(new Request(`${I}/api/v1/athlete/0/activities`), ienv, f)).status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });
});
