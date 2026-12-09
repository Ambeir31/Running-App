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
  const rev = reviewPlan({ weeks, goal, fitness: fit, maxRunDays: 4 });
  test('respects every coaching rule', () => {
    const failed = rev.checks.filter((c) => !c.ok).map((c) => `${c.id}: ${c.detail}`);
    expect(failed).toEqual([]);
  });
  test('taper length follows distance', () => {
    expect(weeks.filter((w) => w.phase === 'taper').length).toBe(profileFor(km, 4).taperWeeks);
  });
  test('long run stays below the cap', () => {
    const max = Math.max(...weeks.flatMap((w) => w.sessions.filter((s) => s.type === 'long').map((s) => s.km)));
    expect(max).toBeLessThanOrEqual(profileFor(km, 4).longRunCap);
  });
});

test('too short a runway is flagged', () => {
  const goal = mk(42.195, '2027-01-10');
  const weeks = buildPlan(goal, fit, avail, START);
  expect(reviewPlan({ weeks, goal, fitness: fit, maxRunDays: 4 }).checks.find((c) => c.id === 'horizon')!.ok).toBe(false);
});

test('an unrealistic target time is flagged', () => {
  const goal = { ...mk(42.195, '2027-03-21'), targetTimeMin: 170 };
  const weeks = buildPlan(goal, fit, avail, START);
  expect(reviewPlan({ weeks, goal, fitness: fit, maxRunDays: 4 }).checks.find((c) => c.id === 'target')!.ok).toBe(false);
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

describe('marathon plan after the independent review', () => {
  const goal: Goal = { raceDate: '2027-03-21', distanceKm: 42.195, name: 'Marathon Gent', targetTimeMin: 225, sideRaces: [{ date: '2026-12-27', name: 'Trail', km: 18, priority: 'B' }] };
  const weeks = buildPlan(goal, fit, avail, START);
  const all = weeks.flatMap((w) => w.sessions);
  test('peak volume and long run suit four run days', () => {
    expect(Math.max(...weeks.map((w) => w.targetKm))).toBeLessThanOrEqual(62);
    expect(Math.max(...all.filter((s) => s.type === 'long').map((s) => s.km))).toBeLessThanOrEqual(26);
  });
  test('long runs include goal-pace work at 5:20/km', () => {
    expect(all.filter((s) => s.type === 'long' && s.note.includes('5:20')).length).toBeGreaterThanOrEqual(3);
  });
  test('quality sessions are defined (warm-up, reps, pace)', () => {
    all.filter((s) => s.type === 'tempo' || s.type === 'interval').filter((s) => !s.note.startsWith('Test')).forEach((s) => expect(s.note).toMatch(/inlopen/));
  });
  test('weekly target equals the sum of its runs, side race included, A-race excluded', () => {
    weeks.forEach((w) => {
      const sum = w.sessions.filter((s) => s.type !== 'strength' && s.date !== goal.raceDate).reduce((a, s) => a + s.km, 0);
      expect(w.targetKm).toBe(Math.round(sum));
    });
    expect(weeks[2].sessions.some((s) => s.type === 'race')).toBe(true);
    expect(weeks[2].sessions.some((s) => s.type === 'long')).toBe(false);
  });
  test('week after the trail has no leg strength within 3 days and no intervals on return', () => {
    expect(all.filter((s) => s.type === 'strength' && s.date >= '2026-12-26' && s.date <= '2026-12-30').every((s) => !s.note.includes('benen'))).toBe(true);
    expect(weeks[4].sessions.some((s) => s.type === 'interval')).toBe(false);
    expect(weeks[4].targetKm).toBeLessThanOrEqual(36);
  });
  test('race week: no long run, shakeout the day before, no strength in the last 3 days, goal race is the A-race', () => {
    const last = weeks[weeks.length - 1];
    expect(last.sessions.some((s) => s.type === 'long')).toBe(false);
    expect(last.sessions.find((s) => s.date === '2027-03-20')?.note).toMatch(/Shakeout/);
    expect(last.sessions.some((s) => s.type === 'strength' && s.date >= '2027-03-18')).toBe(false);
    expect(last.sessions.find((s) => s.type === 'race')?.note).toMatch(/A-wedstrijd/);
  });
  test('no leg strength in the last 14 days before the race', () => {
    expect(all.filter((s) => s.type === 'strength' && s.date >= '2027-03-07').every((s) => !s.note.includes('benen'))).toBe(true);
  });
  test('a test race/time trial sits in January (week 7, before the MP blocks)', () => {
    expect(all.some((s) => s.note.startsWith('Test') && s.date >= '2027-01-04' && s.date <= '2027-01-31')).toBe(true);
  });
});

describe('round 2 review fixes', () => {
  const goal: Goal = { raceDate: '2027-03-21', distanceKm: 42.195, name: 'Marathon Gent', targetTimeMin: 225, sideRaces: [{ date: '2026-12-27', name: 'Trail', km: 18, priority: 'B' }] };
  const weeks = buildPlan(goal, fit, avail, START);
  const all = weeks.flatMap((w) => w.sessions);
  const longs = weeks.flatMap((w) => w.sessions.filter((s) => s.type === 'long').map((s) => s.km));
  test('peak long run 24-26 km and no gap in the build', () => {
    expect(Math.max(...longs)).toBeGreaterThanOrEqual(24);
    expect(Math.max(...longs)).toBeLessThanOrEqual(26);
    const r = reviewPlan({ weeks, goal, fitness: fit, maxRunDays: 4 });
    expect(r.checks.find((c) => c.id === 'longgap')!.ok).toBe(true);
    expect(r.checks.find((c) => c.id === 'legstrength')!.ok).toBe(true);
  });
  test('test week has a long run and a 5 km time trial', () => {
    const w = weeks.find((x) => x.sessions.some((s) => s.note.startsWith('Test: 5 km')))!;
    expect(w).toBeDefined();
    expect(w.sessions.some((s) => s.type === 'long')).toBe(true);
    expect(w.sessions.filter((s) => s.note.startsWith('Test')).length).toBe(1);
  });
  test('intervals recur and the race-pace long runs mention the heart-rate margin', () => {
    expect(all.filter((s) => s.type === 'interval').length).toBeGreaterThanOrEqual(2);
    all.filter((s) => s.type === 'long' && s.note.includes('wedstrijdtempo')).forEach((s) => expect(s.note).toContain('150-165'));
  });
  test('trail race carries pacing advice', () => {
    expect(all.find((s) => s.type === 'race' && s.date === '2026-12-27')!.note).toMatch(/gevoel/);
  });
  test('five run days lower the long-run share', () => {
    const w5 = buildPlan(goal, fit, { ...avail, maxRunDays: 5 }, START);
    w5.slice(8, 12).forEach((w) => {
      const l = w.sessions.find((s) => s.type === 'long');
      if (l) expect(l.km).toBeLessThanOrEqual(Math.ceil(w.targetKm * 0.4));
    });
  });
});

test('the real plan with the trail race passes the whole coach check', () => {
  const goal: Goal = { raceDate: '2027-03-21', distanceKm: 42.195, name: 'Marathon Gent', targetTimeMin: 225, sideRaces: [{ date: '2026-12-27', name: 'Trail', km: 18, priority: 'B' }] };
  const weeks = buildPlan(goal, fit, avail, START);
  const r = reviewPlan({ weeks, goal, fitness: fit, maxRunDays: 4 });
  expect(r.checks.filter((c) => !c.ok).map((c) => `${c.id}: ${c.detail}`)).toEqual([]);
});

describe.each([
  ['2 run days', { ...avail, maxRunDays: 2 }, false],
  ['3 run days', { ...avail, maxRunDays: 3 }, false],
  ['careful (complaints, beginner)', avail, true],
])('plan with %s', (_n, a, careful) => {
  describe.each([['10 km', 10, '2027-03-07'], ['half', 21.0975, '2027-03-21']])('%s', (_g, km, date) => {
    const goal = mk(km, date);
    const f = { ...fit, careful };
    const weeks = buildPlan(goal, f, a, START);
    const rev = reviewPlan({ weeks, goal, fitness: f, maxRunDays: a.maxRunDays });
    test('respects every coaching rule', () => {
      expect(rev.checks.filter((c) => !c.ok).map((c) => `${c.id}: ${c.detail}`)).toEqual([]);
    });
    test('never more run days than chosen', () => {
      weeks.forEach((w) => expect(new Set(w.sessions.filter((s) => s.km > 0 && s.type !== 'race').map((s) => s.date)).size).toBeLessThanOrEqual(a.maxRunDays));
    });
    if (careful) test('no hard intervals', () => {
      expect(weeks.flatMap((w) => w.sessions).some((s) => s.type === 'interval')).toBe(false);
    });
  });
});

describe('strength settings', () => {
  const goal = mk(10, '2027-03-07');
  const all = (a: object) => buildPlan(goal, fit, { ...avail, ...a }, START).flatMap((w) => w.sessions);
  test('0 per week means no strength sessions', () => {
    expect(all({ strengthPerWeek: 0 }).some((s) => s.type === 'strength')).toBe(false);
  });
  test('only the chosen focus is planned', () => {
    const s = all({ strengthPerWeek: 2, strengthFocus: ['upper'] }).filter((x) => x.type === 'strength');
    expect(s.length).toBeGreaterThan(0);
    expect(s.every((x) => x.note.startsWith('Bovenlichaam'))).toBe(true);
  });
  test('legs-only focus is skipped when leg work would be too close to hard runs', () => {
    const rev = reviewPlan({ weeks: buildPlan(goal, fit, { ...avail, strengthFocus: ['legs'] }, START), goal, fitness: fit, maxRunDays: 4 });
    expect(rev.checks.find((c) => c.id === 'legstrength')!.ok).toBe(true);
  });
});
