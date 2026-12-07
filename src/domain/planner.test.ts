import { buildPlan } from './planner';
import { vdotFromRace } from './fitness';

const avail = {
  runDays: [0, 1, 2, 3, 4, 5, 6],
  unavailable: [{ from: '2026-12-24', to: '2026-12-25' }, { from: '2027-01-02', to: '2027-01-09' }],
  maxRunDays: 5,
  strengthPerWeek: 2,
};
const goal = { raceDate: '2027-03-21', distanceKm: 42.195, name: 'Marathon Gent', sideRaces: [{ date: '2026-12-27', name: 'Trail Bastenaken', km: 18, priority: 'B' as const }] };
const fit = { weeklyKm: 35, longestRunKm: 17, vdot: vdotFromRace(8360, 35.5), maxHr: 198 };
const plan = buildPlan(goal, fit, avail, '2026-12-06');
const all = plan.flatMap((w) => w.sessions);
const runs = all.filter((s) => s.type !== 'strength' && s.type !== 'race');

test('plan ends on the marathon with a taper', () => {
  expect(plan[plan.length - 1].phase).toBe('taper');
  expect(all.some((s) => s.date === '2027-03-21' && s.type === 'race')).toBe(true);
});
test('no sessions on unavailable days', () => {
  all.forEach((s) => {
    expect(s.date >= '2026-12-24' && s.date <= '2026-12-25').toBe(false);
    expect(s.date >= '2027-01-02' && s.date <= '2027-01-09').toBe(false);
  });
});
test('max 5 run days per week', () => {
  plan.forEach((w) => expect(w.sessions.filter((s) => s.km > 0 && s.type !== 'race').length).toBeLessThanOrEqual(5));
});
test('2 strength sessions per normal week, never the day before a hard run', () => {
  const hard = new Set(all.filter((s) => ['long', 'tempo', 'interval', 'race'].includes(s.type)).map((s) => s.date));
  all.filter((s) => s.type === 'strength').forEach((s) => {
    const next = new Date(new Date(s.date).getTime() + 86400000).toISOString().slice(0, 10);
    expect(hard.has(next)).toBe(false);
    expect(hard.has(s.date)).toBe(false);
  });
  expect(plan[1].sessions.filter((s) => s.type === 'strength').length).toBe(2);
});
test('trail race 27 dec is planned with mini-taper and no quality work', () => {
  expect(all.find((s) => s.date === '2026-12-27')?.type).toBe('race');
  const w = plan.find((x) => x.start === '2026-12-21')!;
  expect(w.sessions.some((s) => s.type === 'tempo' || s.type === 'interval')).toBe(false);
  expect(runs.some((s) => s.date >= '2026-12-25' && s.date <= '2026-12-28')).toBe(false);
});
test('easy runs carry an HR ceiling of 75% of max HR', () => {
  runs.filter((s) => s.type === 'easy').forEach((s) => expect(s.hrCeiling).toBe(Math.round(198 * 0.75)));
});
test('volume rises at most ~10% outside recovery/taper/race weeks', () => {
  for (let i = 1; i < plan.length; i++) {
    if (plan[i].phase !== 'taper') expect(plan[i].targetKm).toBeLessThanOrEqual(Math.ceil(Math.max(...plan.slice(Math.max(0, i - 4), i).map((w) => w.targetKm)) * 1.11) + 1);
  }
});
