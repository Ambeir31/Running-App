import { KV } from './garmin';
import { handle } from './index';

/** In-memory stand-in for Cloudflare KV (values, metadata, prefix listing). */
function memKV(): KV & { map: Map<string, { v: string; m?: unknown }> } {
  const map = new Map<string, { v: string; m?: unknown }>();
  return {
    map,
    get: async (k) => map.get(k)?.v ?? null,
    put: async (k, v, o) => { map.set(k, { v, m: o?.metadata }); },
    delete: async (k) => { map.delete(k); },
    list: async <M,>({ prefix }: { prefix: string }) => ({ keys: [...map.keys()].filter((k) => k.startsWith(prefix)).sort().map((name) => ({ name, metadata: map.get(name)!.m as M })), list_complete: true }),
  };
}
const W = 'https://bridge.example.workers.dev';
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
const mk = () => ({ APP_URL: 'https://ambeir31.github.io/Running-App', GARMIN_CLIENT_ID: 'gid', GARMIN_CLIENT_SECRET: 'gsecret', GARMIN: memKV() });

async function link(env: ReturnType<typeof mk>) {
  const r1 = await handle(new Request(`${W}/garmin/login?state=st8te123`), env);
  const to = new URL(r1.headers.get('Location')!);
  const f = jest.fn(async (u: string) => {
    if (u.includes('/oauth/token')) return ok({ access_token: 'acc', refresh_token: 'ref', expires_in: 86400 });
    if (u.endsWith('/user/id')) return ok({ userId: 'u-1' });
    return new Response(null, { status: 202 });
  });
  const r2 = await handle(new Request(`${W}/garmin/callback?code=c0de&state=st8te123`), env, f as unknown as typeof fetch);
  const appKey = r2.headers.get('Location')!.split('#garmin=')[1].split('&')[0];
  return { to, f, r2, appKey };
}

describe('Garmin through the bridge', () => {
  it('is off until the Garmin keys and storage are there', async () => {
    const r = await handle(new Request(`${W}/garmin/login?state=st8te123`), { APP_URL: 'https://x.github.io/Running-App' });
    expect(r.headers.get('Location')).toContain('#garmin_error=setup');
    const s = await handle(new Request(`${W}/status`), mk());
    expect(await s.json()).toEqual({ accounts: true, strava: false, garmin: true });
  });

  it('links with PKCE: secret and Garmin tokens stay on the server, the app gets its own key, 30 days are requested', async () => {
    const env = mk();
    const { to, f, r2, appKey } = await link(env);
    expect(to.origin + to.pathname).toBe('https://connect.garmin.com/oauth2Confirm');
    expect(to.searchParams.get('code_challenge_method')).toBe('S256');
    expect(to.searchParams.get('redirect_uri')).toBe(`${W}/garmin/callback`);
    const tokenCall = f.mock.calls.find(([u]) => String(u).includes('/oauth/token'))! as unknown as [string, { body: URLSearchParams }];
    const body = new URLSearchParams(String(tokenCall[1].body));
    expect(body.get('grant_type')).toBe('authorization_code');
    expect(body.get('code_verifier')!.length).toBeGreaterThan(40);
    expect(body.get('client_secret')).toBe('gsecret');
    const loc = r2.headers.get('Location')!;
    expect(loc.startsWith('https://ambeir31.github.io/Running-App/koppeling#garmin=')).toBe(true);
    expect(loc).not.toContain('acc');
    expect(appKey.length).toBeGreaterThan(30);
    expect(f.mock.calls.filter(([u]) => String(u).includes('/backfill/')).map(([u]) => String(u).split('/backfill/')[1].split('?')[0])).toEqual(['activities', 'dailies', 'sleeps', 'hrv']);
  });

  it('keeps pushed data (trimmed) for the app, ignores strangers, and forgets on deregistration', async () => {
    const env = mk();
    const { appKey } = await link(env);
    const push = (b: unknown) => handle(new Request(`${W}/garmin/push`, { method: 'POST', body: JSON.stringify(b) }), env);
    await push({ activities: [{ userId: 'u-1', summaryId: 'a1', activityType: 'RUNNING', startTimeInSeconds: 1765800000, startTimeOffsetInSeconds: 3600, durationInSeconds: 2400, distanceInMeters: 7020, averageHeartRateInBeatsPerMinute: 142, deviceName: 'fenix' }, { userId: 'stranger', summaryId: 'x' }] });
    await push({ sleeps: [{ userId: 'u-1', calendarDate: '2026-12-16', durationInSeconds: 27000, overallSleepScore: { value: 81 } }] });
    const r = await handle(new Request(`${W}/garmin/data?after=0`, { headers: { Authorization: `Bearer ${appKey}` } }), env);
    const { items } = await r.json() as { items: Record<string, unknown>[] };
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ t: 'activity', id: 'a1', type: 'RUNNING', dist: 7020, hr: 142 });
    expect(items[0]).not.toHaveProperty('deviceName');
    expect(items[1]).toMatchObject({ t: 'sleep', date: '2026-12-16', score: 81 });
    expect((await handle(new Request(`${W}/garmin/data`, { headers: { Authorization: 'Bearer wrong-key-wrong-key-wrong' } }), env)).status).toBe(401);
    await push({ deregistrations: [{ userId: 'u-1' }] });
    expect([...env.GARMIN.map.keys()].filter((k) => k.includes('u-1'))).toEqual([]);
  });

  it('follows a ping with the person’s token, but only to Garmin', async () => {
    const env = mk();
    await link(env);
    const f = jest.fn(async () => ok([{ userId: 'u-1', calendarDate: '2026-12-16', restingHeartRateInBeatsPerMinute: 48 }]));
    await handle(new Request(`${W}/garmin/push`, { method: 'POST', body: JSON.stringify({ dailies: [{ userId: 'u-1', callbackURL: 'https://apis.garmin.com/wellness-api/rest/dailies?token=t' }, { userId: 'u-1', callbackURL: 'https://evil.example/x' }] }) }), env, f as unknown as typeof fetch);
    expect(f).toHaveBeenCalledTimes(1);
    expect((f.mock.calls[0] as unknown as [string, { headers: Record<string, string> }])[1].headers.Authorization).toBe('Bearer acc');
    expect([...env.GARMIN.map.values()].some((x) => (x.m as { rhr?: number } | undefined)?.rhr === 48)).toBe(true);
  });
});
