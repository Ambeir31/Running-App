import { autoLogs } from '../domain/activities';

/** Synced runs (Garmin) → logs. */
describe('auto-logging synced runs', () => {
  it('does not overwrite something already logged', () => {
    const acts = [{ date: '2026-12-08', km: 8, minutes: 45, source: 'garmin' as const }];
    expect(autoLogs(acts, [{ date: '2026-12-08', origDate: '2026-12-07', type: 'easy' }], { '2026-12-07|easy': {} })).toEqual([]);
    expect(autoLogs(acts, [{ date: '2026-12-08', origDate: '2026-12-07', type: 'easy' }], {})[0].key).toBe('2026-12-07|easy');
  });
  it('skips runs you deleted, and counts a run from two sources once', () => {
    const placed = [{ date: '2026-12-07', origDate: '2026-12-07', type: 'easy' }];
    const acts = [
      { date: '2026-12-08', km: 7.02, minutes: 40, source: 'garmin' as const, id: '5' },
      { date: '2026-12-08', km: 7, minutes: 40, source: 'fit' as const }, // the same run as a Garmin file
      { date: '2026-12-09', km: 5, minutes: 30, source: 'fit' as const },
    ];
    expect(autoLogs(acts, placed, {}, '2026-12-10').map((l) => l.key)).toEqual(['2026-12-08#s5|easy', '2026-12-09#f20261209500|easy']);
    expect(autoLogs(acts, placed, {}, '2026-12-10', ['5']).map((l) => l.src)).toEqual(['2026-12-09|5']);
  });
  it('logs a run on a rest day as an extra training, once', () => {
    const placed = [{ date: '2026-12-07', origDate: '2026-12-07', type: 'easy' }, { date: '2026-12-09', origDate: '2026-12-09', type: 'strength' }];
    const acts = [
      { date: '2026-11-20', km: 9, minutes: 50, source: 'garmin' as const, id: '7' }, // before the plan: history only
      { date: '2026-12-07', km: 6, minutes: 36, source: 'garmin' as const, id: '8' },
      { date: '2026-12-08', km: 16.4, minutes: 98, source: 'garmin' as const, id: '9', avgHr: 140 },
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
