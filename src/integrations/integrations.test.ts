jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));
import { autoLogs } from '../domain/activities';
import { mergeSource } from '../domain/agenda';
import { fromGoogle, fetchGoogleEvents } from './google';
import { fromOutlook } from './outlook';
import { exchangeCode, fromStrava, loginUrl, parseCallback, StravaLink } from './strava';
import { syncStrava } from './sync';

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const enc = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

describe('Strava in the app', () => {
  it('keeps only runs and reads local time as written', () => {
    expect(fromStrava({ id: 1, sport_type: 'Run', start_date_local: '2026-12-08T07:30:00Z', distance: 10020, moving_time: 3300, average_heartrate: 147.6, max_heartrate: 165 }))
      .toEqual({ date: '2026-12-08', km: 10.02, minutes: 55, avgHr: 148, maxHr: 165, trail: false, source: 'strava' });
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
    expect(r.newLogs).toEqual([{ key: '2026-12-08|easy', date: '2026-12-08', km: 8, minutes: 45, avgHr: 146 }]);
  });
  it('does not overwrite something already logged', () => {
    const acts = [{ date: '2026-12-08', km: 8, minutes: 45, source: 'strava' as const }];
    expect(autoLogs(acts, [{ date: '2026-12-08', origDate: '2026-12-07', type: 'easy' }], { '2026-12-07|easy': {} })).toEqual([]);
    expect(autoLogs(acts, [{ date: '2026-12-08', origDate: '2026-12-07', type: 'easy' }], {})[0].key).toBe('2026-12-07|easy');
  });
});

describe('Google and Outlook calendars', () => {
  it('maps Google events to local time, all-day and free/busy', () => {
    expect(fromGoogle({ id: 'x', summary: 'Werk', start: { dateTime: '2026-12-15T08:00:00+01:00' }, end: { dateTime: '2026-12-15T17:00:00+01:00' } }, 'me'))
      .toMatchObject({ start: '2026-12-15T08:00', end: '2026-12-15T17:00', allDay: false, busy: true, src: 'google' });
    expect(fromGoogle({ id: 'y', summary: 'Kerstmis', transparency: 'transparent', start: { date: '2026-12-25' }, end: { date: '2026-12-26' } }, 'nl.be#holiday'))
      .toMatchObject({ start: '2026-12-25', end: '2026-12-26', allDay: true, busy: false });
    expect(fromGoogle({ id: 'z', status: 'cancelled' }, 'me')).toBeUndefined();
  });
  it('reads every visible Google calendar, page by page', async () => {
    const f = jest.fn()
      .mockResolvedValueOnce(ok({ items: [{ id: 'me' }, { id: 'hidden', hidden: true }] }))
      .mockResolvedValueOnce(ok({ items: [{ id: 'a', start: { dateTime: '2026-12-15T08:00:00Z' }, end: { dateTime: '2026-12-15T09:00:00Z' } }], nextPageToken: 'p2' }))
      .mockResolvedValueOnce(ok({ items: [{ id: 'b', start: { date: '2026-12-18' }, end: { date: '2026-12-21' } }] }));
    const r = await fetchGoogleEvents('tok', '2026-12-01', '2027-03-31', f as unknown as typeof fetch);
    expect(r.calendars).toBe(1);
    expect(r.events.map((e) => e.start)).toEqual(['2026-12-15T09:00', '2026-12-18']);
    expect(f.mock.calls[2][0]).toContain('pageToken=p2');
  });
  it('maps Outlook events (UTC) and their free/busy status', () => {
    expect(fromOutlook({ id: '1', subject: 'Overleg', showAs: 'busy', start: { dateTime: '2026-12-15T16:00:00.0000000' }, end: { dateTime: '2026-12-15T17:30:00.0000000' } }))
      .toMatchObject({ start: '2026-12-15T17:00', end: '2026-12-15T18:30', busy: true, src: 'outlook' });
    expect(fromOutlook({ id: '2', isAllDay: true, showAs: 'free', start: { dateTime: '2026-12-24T00:00:00.0000000' }, end: { dateTime: '2026-12-25T00:00:00.0000000' } }))
      .toMatchObject({ start: '2026-12-24', end: '2026-12-25', allDay: true, busy: false });
    expect(fromOutlook({ id: '3', isCancelled: true, start: { dateTime: '' }, end: { dateTime: '' } })).toBeUndefined();
  });
  it('refreshing one source keeps the others', () => {
    const file = mergeSource(undefined, 'file', [{ id: 'f1', start: '2026-12-15T08:00', end: '2026-12-15T09:00', allDay: false, busy: true, title: 'Werk' }], '2026-12-10');
    const both = mergeSource(file, 'google', [{ id: 'g1', start: '2026-12-16T08:00', end: '2026-12-16T09:00', allDay: false, busy: true, title: 'Tandarts' }], '2026-12-10');
    expect(both.events.map((e) => e.id)).toEqual(['f1', 'g1']);
    expect(both.linked?.google).toBe('2026-12-10');
    const again = mergeSource(both, 'google', [], '2026-12-11');
    expect(again.events.map((e) => e.id)).toEqual(['f1']);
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
