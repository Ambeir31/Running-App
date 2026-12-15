jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
import { autoLogs } from '../domain/activities';
import { exchangeCode, fromStrava, loginUrl, parseCallback, StravaLink } from './strava';
import { syncStrava } from './sync';

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const enc = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

describe('Strava in the app', () => {
  it('keeps only runs and reads local time as written', () => {
    expect(fromStrava({ id: 1, sport_type: 'Run', start_date_local: '2026-12-08T07:30:00Z', distance: 10020, moving_time: 3300, average_heartrate: 147.6, max_heartrate: 165 }))
      .toEqual({ date: '2026-12-08', km: 10.02, minutes: 55, avgHr: 148, maxHr: 165, trail: false, source: 'strava', id: '1' });
    expect(fromStrava({ id: 2, sport_type: 'Ride', start_date_local: '2026-12-08T07:30:00Z', distance: 40000, moving_time: 4000 })).toBeUndefined();
    expect(fromStrava({ id: 3, sport_type: 'TrailRun', start_date_local: '2026-12-27T09:00:00Z', distance: 18000, moving_time: 7200 })?.trail).toBe(true);
  });
  it('accepts tokens only for the login this app started', () => {
    const hash = `#strava=${enc({ access_token: 'a', refresh_token: 'r', expires_at: 1, name: 'Sam' })}&state=s1`;
    expect(parseCallback(hash, 's1')?.tokens?.name).toBe('Sam');
    expect(parseCallback(hash, 'other')?.error).toMatch(/verlopen/);
    expect(parseCallback('#strava_error=denied&state=s1', 's1')?.error).toMatch(/geweigerd/);
    expect(parseCallback('#iets', 's1')).toBeUndefined();
  });
  it('syncs: refreshes an expired token, fetches runs, ticks off planned trainings', async () => {
    const link: StravaLink = { access_token: 'old', refresh_token: 'r', expires_at: 1, connectedAt: '2026-12-01' };
    const f = jest.fn()
      .mockResolvedValueOnce(ok({ access_token: 'new', refresh_token: 'r2', expires_at: 4000000000 }))
      .mockResolvedValueOnce(ok([
        { id: 1, sport_type: 'Run', start_date_local: '2026-12-08T07:30:00Z', distance: 8000, moving_time: 2700, average_heartrate: 146 },
        { id: 2, sport_type: 'Walk', start_date_local: '2026-12-09T07:30:00Z', distance: 3000, moving_time: 2700 },
      ]));
    const placed = [{ date: '2026-12-08', origDate: '2026-12-08', type: 'easy' }, { date: '2026-12-09', origDate: '2026-12-09', type: 'strength' }, { date: '2026-12-12', origDate: '2026-12-12', type: 'long' }];
    const r = await syncStrava('https://w.example', link, [], placed, {}, '2026-12-10', f as unknown as typeof fetch);
    expect(f.mock.calls[0][0]).toBe('https://w.example/refresh');
    expect(f.mock.calls[1][1].headers.Authorization).toBe('Bearer new');
    expect(r.strava).toMatchObject({ access_token: 'new', refresh_token: 'r2' });
    expect(r.strava.lastSync).toBeGreaterThan(0);
    expect(r.activities).toHaveLength(1);
    expect(r.newLogs).toEqual([{ key: '2026-12-08|easy', date: '2026-12-08', km: 8, minutes: 45, avgHr: 146, src: '1' }]);
  });
  it('does not overwrite something already logged', () => {
    const acts = [{ date: '2026-12-08', km: 8, minutes: 45, source: 'strava' as const }];
    expect(autoLogs(acts, [{ date: '2026-12-08', origDate: '2026-12-07', type: 'easy' }], { '2026-12-07|easy': {} })).toEqual([]);
    expect(autoLogs(acts, [{ date: '2026-12-08', origDate: '2026-12-07', type: 'easy' }], {})[0].key).toBe('2026-12-07|easy');
  });
  it('skips runs you deleted, and counts a run from two sources once', () => {
    const placed = [{ date: '2026-12-07', origDate: '2026-12-07', type: 'easy' }];
    const acts = [
      { date: '2026-12-08', km: 7.02, minutes: 40, source: 'strava' as const, id: '5' },
      { date: '2026-12-08', km: 7, minutes: 40, source: 'fit' as const }, // the same run as a Garmin file
      { date: '2026-12-09', km: 5, minutes: 30, source: 'fit' as const },
    ];
    expect(autoLogs(acts, placed, {}, '2026-12-10').map((l) => l.key)).toEqual(['2026-12-08#s5|easy', '2026-12-09#f20261209500|easy']);
    expect(autoLogs(acts, placed, {}, '2026-12-10', ['5']).map((l) => l.src)).toEqual(['2026-12-09|5']);
  });
  it('logs a run on a rest day as an extra training, once', () => {
    const placed = [{ date: '2026-12-07', origDate: '2026-12-07', type: 'easy' }, { date: '2026-12-09', origDate: '2026-12-09', type: 'strength' }];
    const acts = [
      { date: '2026-11-20', km: 9, minutes: 50, source: 'strava' as const, id: '7' }, // before the plan: history only
      { date: '2026-12-07', km: 6, minutes: 36, source: 'strava' as const, id: '8' },
      { date: '2026-12-08', km: 16.4, minutes: 98, source: 'strava' as const, id: '9', avgHr: 140 },
    ];
    const first = autoLogs(acts, placed, {}, '2026-12-10');
    expect(first.map((l) => l.key)).toEqual(['2026-12-07|easy', '2026-12-08#s9|long']);
    const logs = Object.fromEntries(first.map((l) => [l.key, l]));
    expect(autoLogs(acts, placed, logs, '2026-12-10')).toEqual([]); // next sync: nothing new
    // A run you already logged yourself (as an extra, same distance) is not added again.
    const own = { '2026-12-08#me|long': { key: '2026-12-08#me|long', date: '2026-12-08', km: 16.5, minutes: 100 } };
    expect(autoLogs(acts, placed, { '2026-12-07|easy': first[0], ...own }, '2026-12-10')).toEqual([]);
  });
});

describe('Strava direct mode (own app, no bridge)', () => {
  const api = { clientId: '123', secret: 'abc' };
  it('builds the authorize URL with our redirect', () => {
    const u = new URL(loginUrl(api, 'st4te', 'https://x.github.io/Running-App/koppeling'));
    expect(u.origin + u.pathname).toBe('https://www.strava.com/oauth/authorize');
    expect(u.searchParams.get('redirect_uri')).toBe('https://x.github.io/Running-App/koppeling');
    expect(u.searchParams.get('scope')).toBe('read,activity:read_all');
  });
  it('exchanges the code with a form POST and checks state and scope', async () => {
    const f = jest.fn(async () => new Response(JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_at: 9e9, athlete: { firstname: 'Sam' } })));
    const r = await exchangeCode(api, '?state=s1&code=c&scope=read,activity:read_all', 's1', f as unknown as typeof fetch);
    expect(r?.tokens?.name).toBe('Sam');
    const body = (f.mock.calls[0] as unknown as [string, RequestInit])[1].body as URLSearchParams;
    expect(body.get('client_secret')).toBe('abc');
    expect(body.get('grant_type')).toBe('authorization_code');
    expect(await exchangeCode(api, '?state=other&code=c', 's1', f as unknown as typeof fetch)).toBeUndefined();
    expect((await exchangeCode(api, '?state=s1&code=c&scope=read', 's1', f as unknown as typeof fetch))?.error).toMatch(/activiteiten/);
  });
  it('syncs directly with refresh and access_token in the query', async () => {
    const urls: string[] = [];
    const f = jest.fn(async (u: string) => {
      urls.push(u);
      if (u.endsWith('/oauth/token')) return new Response(JSON.stringify({ access_token: 'new', refresh_token: 'r2', expires_at: 9e9 }));
      return new Response(JSON.stringify([{ id: 1, sport_type: 'Run', start_date_local: '2026-12-09T18:00:00Z', distance: 8000, moving_time: 2700 }]));
    });
    const link: StravaLink = { access_token: 'old', refresh_token: 'r', expires_at: 1, connectedAt: '2026-12-01' };
    const r = await syncStrava(api, link, [], [], {}, '2026-12-10', f as unknown as typeof fetch);
    expect(r.found).toBe(1);
    expect(urls[1]).toMatch(/^https:\/\/www\.strava\.com\/api\/v3\/athlete\/activities\?.*access_token=new/);
    expect(r.strava.refresh_token).toBe('r2');
  });
});
