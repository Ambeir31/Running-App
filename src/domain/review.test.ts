import { vdotFromRace } from './fitness';
import { buildPlan, profileFor } from './planner';
import { computeProgress } from './progress';
import { reviewPlan } from './review';
import { Goal } from './types';

const avail = { runDays: [0, 1, 2, 3, 4, 5, 6], unavailable: [], maxRunDays: 4, strengthPerWeek: 2 };
const fit = { weeklyKm: 35, longestRunKm: 17, vdot: vdotFromRace(8360, 35.5), maxHr: 198 };
const START = '2026-12-07';
const mk = (km: number, date: string): Goal => ({ raceDate: date, distanceKm: km, name: 'Test' });

describe.each([
  ['5 km', 5, '2027-02-14'],
  ['10 km', 10, '2027-03-07'],
  ['halve marathon', 21.0975, '2027-03-21'],
  ['marathon', 42.195, '2027-03-21'],
])('plan for %s', (_n, km, date) => {
  const goal = mk(km, date);
  const weeks = buildPlan(goal, fit, avail, START);
  const rev = reviewPlan({ weeks, goal, fitness: fit });
  test('respects every coaching rule', () => {
    const failed = rev.checks.filter((c) => !c.ok).map((c) => `${c.id}: ${c.detail}`);
    expect(failed).toEqual([]);
  });
  test('taper length follows distance', () => {
    expect(weeks.filter((w) => w.phase === 'taper').length).toBe(profileFor(km).taperWeeks);
  });
  test('long run stays below the cap', () => {
    const max = Math.max(...weeks.flatMap((w) => w.sessions.filter((s) => s.type === 'long').map((s) => s.km)));
    expect(max).toBeLessThanOrEqual(profileFor(km).longRunCap);
  });
});

test('too short a runway is flagged', () => {
  const goal = mk(42.195, '2027-01-10');
  const weeks = buildPlan(goal, fit, avail, START);
  expect(reviewPlan({ weeks, goal, fitness: fit }).checks.find((c) => c.id === 'horizon')!.ok).toBe(false);
});

test('an unrealistic target time is flagged', () => {
  const goal = { ...mk(42.195, '2027-03-21'), targetTimeMin: 170 };
  const weeks = buildPlan(goal, fit, avail, START);
  expect(reviewPlan({ weeks, goal, fitness: fit }).checks.find((c) => c.id === 'target')!.ok).toBe(false);
});

test('repeated pain complaints raise a warning', () => {
  const goal = mk(10, '2027-03-07');
  const weeks = buildPlan(goal, fit, avail, START);
  const r = reviewPlan({ weeks, goal, fitness: fit, today: '2026-12-20', feedback: [{ date: '2026-12-15', pain: ['Knie'] }, { date: '2026-12-18', pain: ['Knie'] }] });
  expect(r.checks.find((c) => c.id === 'pain')!.ok).toBe(false);
});

test('progress counts logged runs and improves the prediction with volume', () => {
  const goal = { ...mk(42.195, '2027-03-21'), targetTimeMin: 225 };
  const weeks = buildPlan(goal, fit, avail, START);
  const runs = weeks[0].sessions.filter((s) => s.km > 0 && s.type !== 'strength');
  const logs = Object.fromEntries(runs.map((s) => [`${s.date}|${s.type}`, { key: `${s.date}|${s.type}`, date: s.date, km: s.km, minutes: s.km * 6 }]));
  const p = computeProgress({ weeks, logs, goal, fitness: fit, today: '2026-12-14' });
  expect(p.doneRuns).toBe(runs.length);
  expect(p.completionPct).toBeGreaterThan(0.99);
  expect(p.nowPredMin).toBeLessThanOrEqual(p.startPredMin);
  expect(p.weekly[0].done).toBeGreaterThan(0);
});

test('foundation weeks are easy, quality continues (shorter) in the taper', () => {
  const goal = mk(42.195, '2027-03-21');
  const weeks = buildPlan(goal, fit, avail, START);
  expect(weeks.slice(0, 3).some((w) => w.sessions.some((s) => s.type === 'tempo' || s.type === 'interval'))).toBe(false);
  const taper = weeks.filter((w) => w.phase === 'taper');
  expect(taper[0].sessions.some((s) => s.type === 'tempo' || s.type === 'interval')).toBe(true);
  expect(weeks[weeks.length - 1].sessions.some((s) => s.type === 'tempo' || s.type === 'interval')).toBe(false);
});
