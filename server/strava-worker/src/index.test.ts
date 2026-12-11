import { handle } from './index';

const env = { STRAVA_CLIENT_ID: '123', STRAVA_CLIENT_SECRET: 'geheim', APP_URL: 'https://ambeir31.github.io/Running-App' };
const W = 'https://running-coach-strava.example.workers.dev';
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

describe('Strava worker', () => {
  it('sends the person to Strava with the right scope and state', async () => {
    const r = await handle(new Request(`${W}/login?state=abcDEF123`), env);
    expect(r.status).toBe(302);
    const to = new URL(r.headers.get('Location')!);
    expect(to.origin + to.pathname).toBe('https://www.strava.com/oauth/authorize');
    expect(to.searchParams.get('redirect_uri')).toBe(`${W}/callback`);
    expect(to.searchParams.get('scope')).toBe('read,activity:read_all');
    expect(to.searchParams.get('state')).toBe('abcDEF123');
  });

  it('swaps the code for tokens (secret only server-side) and returns them in the fragment', async () => {
    const f = jest.fn().mockResolvedValue(ok({ access_token: 'acc', refresh_token: 'ref', expires_at: 1900000000, athlete: { firstname: 'Sam', lastname: 'X' } }));
    const r = await handle(new Request(`${W}/callback?code=c0de&state=abcDEF123&scope=read,activity:read_all`), env, f);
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
    const denied = await handle(new Request(`${W}/callback?error=access_denied&state=abcDEF123`), env);
    expect(denied.headers.get('Location')).toContain('#strava_error=denied');
    const scope = await handle(new Request(`${W}/callback?code=x&state=abcDEF123&scope=read`), env);
    expect(scope.headers.get('Location')).toContain('#strava_error=scope');
  });

  it('refreshes tokens and proxies trimmed activities with CORS for the app only', async () => {
    const f = jest.fn()
      .mockResolvedValueOnce(ok({ access_token: 'new', refresh_token: 'ref2', expires_at: 2 }))
      .mockResolvedValueOnce(ok([{ id: 1, sport_type: 'Run', start_date_local: '2026-12-08T07:30:00Z', distance: 10020, moving_time: 3300, elapsed_time: 3400, average_heartrate: 148, max_heartrate: 165, map: { polyline: 'xyz' }, name: 'Ochtendloop' }]));
    const r1 = await handle(new Request(`${W}/refresh`, { method: 'POST', body: JSON.stringify({ refresh_token: 'ref' }) }), env, f);
    expect(await r1.json()).toEqual({ access_token: 'new', refresh_token: 'ref2', expires_at: 2 });
    expect(r1.headers.get('Access-Control-Allow-Origin')).toBe('https://ambeir31.github.io');
    const r2 = await handle(new Request(`${W}/activities?after=100&page=1`, { headers: { Authorization: 'Bearer new' } }), env, f);
    expect(f.mock.calls[1][0]).toBe('https://www.strava.com/api/v3/athlete/activities?after=100&page=1&per_page=100');
    const list = await r2.json();
    expect(list[0]).toMatchObject({ sport_type: 'Run', distance: 10020, average_heartrate: 148 });
    expect(list[0].map).toBeUndefined();
    expect(list[0].name).toBeUndefined();
    const none = await handle(new Request(`${W}/activities`), env, f);
    expect(none.status).toBe(401);
  });
});

describe('agenda links (/ics)', () => {
  const cal = 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:Werk\r\nEND:VEVENT\r\nEND:VCALENDAR';
  const text = (body: string, status = 200) => new Response(body, { status });
  const ics = (u: string) => new Request(`${W}/ics?url=${encodeURIComponent(u)}`, { headers: { Origin: 'https://ambeir31.github.io' } });

  it('passes an iCloud webcal link through as https, with CORS for the app', async () => {
    const f = jest.fn().mockResolvedValue(text(cal));
    const r = await handle(ics('webcal://p34-caldav.icloud.com/published/2/ABC'), env, f);
    expect(f.mock.calls[0][0]).toBe('https://p34-caldav.icloud.com/published/2/ABC');
    expect(r.status).toBe(200);
    expect(await r.text()).toContain('SUMMARY:Werk');
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe('https://ambeir31.github.io');
    expect(r.headers.get('Cache-Control')).toBe('no-store');
  });
  it('refuses other hosts (no open proxy)', async () => {
    const f = jest.fn();
    for (const u of ['https://evil.example.com/x.ics', 'http://p34-caldav.icloud.com/x', 'https://p34-caldav.icloud.com.evil.com/x', 'niet-een-link']) {
      expect((await handle(ics(u), env, f)).status).toBe(400);
    }
    expect(f).not.toHaveBeenCalled();
  });
  it('reports a removed link and non-calendar answers', async () => {
    expect((await handle(ics('https://calendar.google.com/calendar/ical/x/basic.ics'), env, jest.fn().mockResolvedValue(text('weg', 404)))).status).toBe(404);
    expect((await handle(ics('https://calendar.google.com/calendar/ical/x/basic.ics'), env, jest.fn().mockResolvedValue(text('<html>')))).status).toBe(422);
  });
  it('works without Strava settings, while Strava routes say they are not set up', async () => {
    const bare = { APP_URL: env.APP_URL };
    expect((await handle(ics('https://p1-caldav.icloud.com/published/2/A'), bare, jest.fn().mockResolvedValue(text(cal)))).status).toBe(200);
    const login = await handle(new Request(`${W}/login?state=abcDEF123`), bare);
    expect(login.headers.get('Location')).toContain('#strava_error=setup');
    expect((await handle(new Request(`${W}/refresh`, { method: 'POST', body: '{}' }), bare)).status).toBe(503);
    expect(await (await handle(new Request(`${W}/status`), bare)).json()).toEqual({ strava: false, agenda: true });
  });
});
