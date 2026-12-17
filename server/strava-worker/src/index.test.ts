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
    expect(await r.json()).toEqual({ accounts: true, garmin: false });
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe('https://ambeir31.github.io');
    expect(await (await handle(new Request(`${W}/status`), { APP_URL: 'https://x.github.io/a' })).json()).toEqual({ accounts: false, garmin: false });
    expect((await handle(new Request(`${W}/login`), mk())).status).toBe(404); // Strava is gone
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
