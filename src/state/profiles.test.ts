import { neutralData, normalize, parseImport, profileKey, MAIN_ID } from './profiles';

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
