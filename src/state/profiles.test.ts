import { applyAssessment, mergeActivities, mergeStored, neutralData, normalize, parseImport, profileKey, MAIN_ID } from './profiles';

const TODAY = '2026-12-09';
const OLD = { // data saved before profiles existed (no `onboarded`)
  goal: { raceDate: '2027-03-21', distanceKm: 42.195, name: 'Marathon Gent', targetTimeMin: 225 },
  maxHr: 198, weeklyKm: 35, longestRunKm: 17, vdot: 47.9, planStart: '2026-12-07', moves: {}, feedback: [], logs: {}, goalHistory: [],
  avail: { runDays: [0, 1, 2, 3, 4, 5, 6], unavailable: [], maxRunDays: 4, strengthPerWeek: 2 },
};

describe('profiles', () => {
  test('existing data is kept untouched and counts as onboarded', () => {
    const d = normalize(OLD, TODAY);
    expect(d.onboarded).toBe(true);
    expect(d.goal).toEqual(OLD.goal);
    expect(d.maxHr).toBe(198);
    expect(d.planStart).toBe('2026-12-07');
  });
  test('a new person starts neutral and un-onboarded, with no personal data', () => {
    const d = neutralData(TODAY);
    const json = JSON.stringify(d);
    expect(d.onboarded).toBe(false);
    expect(json).not.toMatch(/Gent|Bastenaken|198/);
    expect(d.goal.raceDate > TODAY).toBe(true);
    expect(d.planStart).toBe(TODAY);
    expect(d.goal.sideRaces).toBeUndefined();
  });
  test('empty or corrupt storage falls back to neutral data', () => {
    expect(normalize(null, TODAY).onboarded).toBe(false);
    expect(normalize('x', TODAY).onboarded).toBe(false);
  });
  test('the first profile keeps the original key, others are separate', () => {
    expect(profileKey(MAIN_ID)).toBe('running-app/v1');
    expect(profileKey('abc')).not.toBe(profileKey(MAIN_ID));
  });
  test('export/import round-trips and rejects garbage', () => {
    const back = parseImport(JSON.stringify(normalize(OLD, TODAY)), TODAY)!;
    expect(back.goal).toEqual(OLD.goal);
    expect(back.onboarded).toBe(true);
    expect(parseImport('not json', TODAY)).toBeUndefined();
    expect(parseImport('{"a":1}', TODAY)).toBeUndefined();
  });
});

describe('Garmin data in the profile', () => {
  it('keeps a year of runs without duplicates and restarts the plan at the current level', () => {
    const today = '2026-12-09';
    const s = { ...neutralData(today), onboarded: true, planStart: '2026-09-01', maxHr: 190 };
    const acts = mergeActivities([{ date: '2025-06-01', km: 5, minutes: 30, source: 'csv' }, { date: '2026-12-01', km: 10, minutes: 55, source: 'csv' }],
      [{ date: '2026-12-01', km: 10.1, minutes: 55, avgHr: 150, source: 'fit' }], today);
    expect(acts).toHaveLength(1);
    expect(acts[0].avgHr).toBe(150);
    const p = applyAssessment(s, { runs: 10, weeklyKm: 30, perWeek: 4, longestKm: 14, longestMin: 80, vdot: 45, maxHrSeen: 196, daysSinceLast: 1, historyWeeks: 50, level: 'recreational', continuousMin: 45 }, today);
    expect(p).toMatchObject({ weeklyKm: 30, longestRunKm: 14, vdot: 45, maxHr: 196, planStart: today });
    expect(p.health?.level).toBe('recreational');
  });
});

describe('mergeStored (two devices changed the profile)', () => {
  it('takes the newer settings but keeps every training of both', () => {
    const base = neutralData('2026-12-10');
    const local = { ...base, weeklyKm: 20, logs: { 'a|easy': { key: 'a|easy', date: '2026-12-08', km: 5, minutes: 30 } }, feedback: [{ date: '2026-12-08', rpe: 4, fatigue: 2, pain: [], note: '' }],
      garmin: { key: 'k'.repeat(24), connectedAt: '2026-12-01', lastSync: 500 } };
    const remote = { ...base, weeklyKm: 30, logs: { 'b|long': { key: 'b|long', date: '2026-12-09', km: 12, minutes: 70 } }, feedback: [],
      garmin: { key: 'k'.repeat(24), connectedAt: '2026-12-01', lastSync: 300 } };
    const m = mergeStored(local, remote, '2026-12-10');
    expect(m.weeklyKm).toBe(30);
    expect(Object.keys(m.logs).sort()).toEqual(['a|easy', 'b|long']);
    expect(m.feedback).toHaveLength(1);
    expect(m.garmin?.lastSync).toBe(500);
  });
});
