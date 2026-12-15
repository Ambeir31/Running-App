import { buildPlan } from '../domain/planner';
import { computeProgress } from '../domain/progress';
import { extraKey, extrasOn, extraType, isExtra, retype } from './extraRuns';

const goal = { name: 'Test', distanceKm: 21.0975, raceDate: '2027-03-21' };
const fit = { weeklyKm: 30, longestRunKm: 14, vdot: 45, maxHr: 190 };
const avail = { runDays: [0, 1, 2, 3, 4, 5, 6], unavailable: [], maxRunDays: 4, strengthPerWeek: 0 };

test('extra keys never clash with planned keys and keep their type', () => {
  const k = extraKey('2026-12-13', 'long', 'a1');
  expect(k).toBe('2026-12-13#a1|long');
  expect(isExtra({ key: k })).toBe(true);
  expect(isExtra({ key: '2026-12-13|long' })).toBe(false);
  expect(extraType({ key: k })).toBe('long');
  expect(retype(k, 'easy')).toBe('2026-12-13#a1|easy');
});

test('extras are listed per day and count for volume and the longest run', () => {
  const weeks = buildPlan(goal, fit, avail, '2026-12-07');
  const k = extraKey('2026-12-09', 'long', 'x');
  const logs = { [k]: { key: k, date: '2026-12-09', km: 16, minutes: 95 } };
  expect(extrasOn(logs, '2026-12-09')).toHaveLength(1);
  expect(extrasOn(logs, '2026-12-10')).toHaveLength(0);
  const p = computeProgress({ weeks, logs, goal, fitness: fit, today: '2026-12-14' });
  expect(p.weekly[0].done).toBe(16);
  expect(p.longestDone).toBe(16);
});
