import { cleanKey, fetchIntervals, fromIntervals, intervalsBase, testIntervals, wellnessFrom } from './intervals';

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

describe('intervals.icu', () => {
  it('turns runs and other sports into activities', () => {
    expect(fromIntervals({ id: 77, type: 'Run', start_date_local: '2026-12-17T07:30:00', distance: 10025, moving_time: 3300, average_heartrate: 147.6, max_heartrate: 165 }))
      .toEqual({ date: '2026-12-17', km: 10, minutes: 55, avgHr: 148, maxHr: 165, trail: false, source: 'intervals', id: 'i77' });
    expect(fromIntervals({ id: 78, type: 'TrailRun', start_date_local: '2026-12-27T09:00:00', distance: 18000, moving_time: 7200 })?.trail).toBe(true);
    expect(fromIntervals({ id: 79, type: 'Ride', start_date_local: '2026-12-16T10:00:00', distance: 30000, moving_time: 3600 })).toMatchObject({ sport: 'RIDE', km: 30 });
    expect(fromIntervals({ id: 80, type: 'Run', start_date_local: '2026-12-16T10:00:00', moving_time: 0 })).toBeUndefined();
  });

  it('reads recovery per day', () => {
    expect(wellnessFrom([{ id: '2026-12-17', restingHR: 47, hrv: 61.6, sleepSecs: 26100, sleepScore: 80 }, { id: '2026-12-16' }]))
      .toEqual({ '2026-12-17': { rhr: 47, hrv: 62, sleepMin: 435, sleepScore: 80 } });
  });

  it('calls the bridge with the key as basic auth (user API_KEY), athlete 0 = the owner of the key', async () => {
    const f = jest.fn(async (u: string) => ok(u.includes('/activities') ? [{ id: 1, type: 'Run', start_date_local: '2026-12-10T08:00:00', distance: 5000, moving_time: 1800 }] : u.includes('/wellness') ? [] : { firstname: 'Sam' }));
    const base = intervalsBase('https://bridge.example/');
    expect(base).toBe('https://bridge.example/intervals');
    expect(await testIntervals(base, ' abc def123 \n', f as unknown as typeof fetch)).toBe('Sam');
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://bridge.example/intervals/api/v1/athlete/0');
    expect((init.headers as Record<string, string>).Authorization).toBe(`Basic ${btoa('API_KEY:abcdef123')}`);
    const r = await fetchIntervals(base, 'abcdef123', '2026-12-01', '2026-12-18', f as unknown as typeof fetch);
    expect(String(f.mock.calls[1][0])).toContain('/activities?oldest=2026-12-01&newest=2026-12-18');
    expect(r.activities).toHaveLength(1);
    expect(cleanKey('a b\u200Bc')).toBe('abc');
  });

  it('says clearly when the key is refused', async () => {
    const f = jest.fn(async () => new Response('', { status: 403 }));
    await expect(testIntervals('https://intervals.icu', 'abcdef123456', f as unknown as typeof fetch)).rejects.toThrow('key');
  });
});
