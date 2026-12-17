import { assess, autoLogs } from '../domain/activities';
import { fromGarmin, GarminItem, latestWellness, parseGarminCallback, sportName } from './garmin';

const items: GarminItem[] = [
  // 16 Dec 2026, 07:00 local in Belgium (UTC+1)
  { t: 'activity', id: '11', type: 'RUNNING', start: 1797400800, off: 3600, dur: 2520, dist: 7030, hr: 141.6, maxHr: 166, at: 1 },
  { t: 'activity', id: '12', type: 'ROAD_BIKING', start: 1797436000, off: 3600, dur: 3600, dist: 30100, hr: 128, at: 1 },
  { t: 'daily', date: '2026-12-16', rhr: 47, steps: 9100, stress: -1, at: 1 },
  { t: 'sleep', date: '2026-12-16', dur: 26100, score: 79, at: 1 },
  { t: 'hrv', date: '2026-12-15', avg: 62, at: 1 },
];

describe('Garmin Connect in the app', () => {
  it('reads the key from the callback only for the login this app started', () => {
    expect(parseGarminCallback('#garmin=abcdefghijklmnopqrstuvwxyz012345&state=s1', 's1')).toEqual({ key: 'abcdefghijklmnopqrstuvwxyz012345' });
    expect(parseGarminCallback('#garmin=abcdefghijklmnopqrstuvwxyz012345&state=s1', 's2')?.error).toMatch(/verlopen/);
    expect(parseGarminCallback('#garmin_error=setup&state=s1', 's1')?.error).toMatch(/tussenserver/);
    expect(parseGarminCallback('#strava=x&state=s1', 's1')).toBeUndefined();
  });
  it('turns pushes into runs, other sports and recovery per day', () => {
    const g = fromGarmin(items);
    expect(g.activities[0]).toMatchObject({ date: '2026-12-16', km: 7.03, minutes: 42, avgHr: 142, source: 'garmin', id: 'g11' });
    expect(g.activities[0].sport).toBeUndefined();
    expect(g.activities[1]).toMatchObject({ sport: 'ROAD_BIKING', km: 30.1 });
    expect(g.wellness['2026-12-16']).toEqual({ rhr: 47, steps: 9100, sleepMin: 435, sleepScore: 79 });
    expect(latestWellness(g.wellness)).toMatchObject({ rhr: 47, hrv: 62, sleepMin: 435 });
    expect(sportName('ROAD_BIKING')).toBe('Fietsen');
    expect(sportName('TRAIL_RUNNING')).toBe('Traillopen');
  });
  it('counts only runs for the level and for logging, never a bike ride', () => {
    const g = fromGarmin(items);
    expect(assess(g.activities, '2026-12-17')?.longestKm).toBe(7);
    const logs = autoLogs(g.activities, [{ date: '2026-12-14', origDate: '2026-12-14', type: 'easy' }], {}, '2026-12-17');
    expect(logs.map((l) => l.key)).toEqual(['2026-12-16#sg11|easy']);
  });
});
