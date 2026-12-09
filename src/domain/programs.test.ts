import { buildPlan } from './planner';
import { planTrack, recommendedDate } from './programs';
import { reviewPlan } from './review';
import { entryStage, startToRunWeeks, STAGES } from './startToRun';
import { Fitness, Goal, GoalKind, TrainLevel } from './types';

const TODAY = '2026-12-07';
const avail = (days: number) => ({ runDays: [0, 1, 2, 3, 4, 5, 6], unavailable: [], maxRunDays: days, strengthPerWeek: 1 });
const GOALS: { kind: GoalKind; km: number; elev?: number }[] = [
  { kind: 'start', km: 5 }, { kind: '5k', km: 5 }, { kind: '10k', km: 10 }, { kind: 'half', km: 21.0975 }, { kind: 'marathon', km: 42.195 }, { kind: 'trail', km: 20, elev: 600 },
];
const PEOPLE: { name: string; f: Fitness }[] = [
  { name: 'nul', f: { weeklyKm: 0, longestRunKm: 0, continuousMin: 0, vdot: 30, maxHr: 190, level: 'novice' } },
  { name: '10 min', f: { weeklyKm: 4, longestRunKm: 2, continuousMin: 10, vdot: 31, maxHr: 190, level: 'novice' } },
  { name: 'novice', f: { weeklyKm: 12, longestRunKm: 6, continuousMin: 40, vdot: 36, maxHr: 185, level: 'novice' } },
  { name: 'intermediate', f: { weeklyKm: 28, longestRunKm: 12, vdot: 44, maxHr: 190, level: 'intermediate' } },
  { name: 'advanced', f: { weeklyKm: 50, longestRunKm: 18, vdot: 52, maxHr: 188, level: 'advanced' } },
];

function make(kind: GoalKind, km: number, f: Fitness, days: number, careful: boolean, elev?: number) {
  const fit = { ...f, careful };
  const g0: Goal = { raceDate: '2099-01-01', distanceKm: km, kind, name: kind, elevationM: elev };
  const tr = planTrack(g0, fit, days, 0);
  const goal = { ...g0, raceDate: recommendedDate(TODAY, tr.recommendedWeeks) };
  const weeks = buildPlan(goal, fit, avail(days), TODAY);
  return { goal, fit, weeks, tr, review: reviewPlan({ weeks, goal, fitness: fit, maxRunDays: days }) };
}

describe('every goal × level × run days × careful gives a plan that passes the coach checks', () => {
  for (const g of GOALS) for (const p of PEOPLE) for (const days of [2, 3, 4, 5]) for (const careful of [false, true]) {
    test(`${g.kind} · ${p.name} · ${days}d${careful ? ' · voorzichtig' : ''}`, () => {
      const { weeks, review, tr } = make(g.kind, g.km, p.f, days, careful, g.elev);
      expect(weeks.length).toBe(Math.max(1, tr.recommendedWeeks));
      const failed = review.checks.filter((c) => !c.ok && c.id !== 'target' && !(c.id === 'specific' && days === 2 && g.km > 25));
      expect(failed.map((c) => `${c.id}: ${c.detail}`)).toEqual([]);
    });
  }
});

test('a beginner who cannot run starts with run/walk and ends Start to Run at 30 minutes non-stop', () => {
  const { weeks } = make('10k', 10, PEOPLE[0].f, 3, false);
  const first = weeks[0].sessions.filter((s) => s.type === 'runwalk');
  expect(first).toHaveLength(3);
  expect(first[0].intervals).toEqual({ run: 60, walk: 90, reps: 8 });
  const lastStart = weeks.filter((w) => w.phase === 'start').pop()!;
  expect(lastStart.sessions.find((s) => s.type === 'runwalk')!.intervals!.run).toBe(1800);
  expect(weeks.some((w) => w.phase === 'build' || w.phase === 'peak')).toBe(true);
  expect(weeks.flat().some((w) => w.sessions.some((s) => s.type === 'race' && s.km === 10))).toBe(true);
});

test('Start to Run goal ends with the 30-minute test and has no race', () => {
  const { weeks } = make('start', 5, PEOPLE[0].f, 3, false);
  expect(weeks.length).toBe(10);
  const all = weeks.flatMap((w) => w.sessions);
  expect(all.some((s) => s.type === 'race')).toBe(false);
  expect(all.filter((s) => s.type === 'runwalk').pop()!.note).toMatch(/Eindtest/);
});

test('careful starters get the slower 12-week variant; experience skips early stages', () => {
  expect(startToRunWeeks(0, false)).toHaveLength(10);
  expect(startToRunWeeks(0, true)).toHaveLength(12);
  expect(startToRunWeeks(10, false)[0]).toBe(entryStage(10));
  expect(startToRunWeeks(45, false)).toHaveLength(0);
  expect(STAGES[STAGES.length - 1]).toEqual({ run: 1800, walk: 0, reps: 1 });
});

test('novices get no intervals or marathon-pace work; advanced 5-day runners get two quality sessions', () => {
  const nov = make('half', 21.0975, PEOPLE[2].f, 3, false).weeks.flatMap((w) => w.sessions);
  expect(nov.some((s) => s.type === 'interval')).toBe(false);
  expect(nov.some((s) => s.note.includes('wedstrijdtempo') && s.type === 'long')).toBe(false);
  const adv = make('10k', 10, PEOPLE[4].f, 5, false).weeks;
  expect(adv.some((w) => w.sessions.filter((s) => s.type === 'tempo' || s.type === 'interval').length >= 2)).toBe(true);
});

test('long run grows gradually towards a goal-specific distance', () => {
  const longs = (kind: GoalKind, km: number, p: number) => make(kind, km, PEOPLE[p].f, 4, false).weeks.flatMap((w) => w.sessions).filter((s) => s.type === 'long').map((s) => s.km);
  expect(Math.max(...longs('5k', 5, 3))).toBeLessThanOrEqual(12);
  expect(Math.max(...longs('10k', 10, 2))).toBeLessThanOrEqual(12);
  expect(Math.max(...longs('half', 21.0975, 2))).toBeGreaterThanOrEqual(14);
  expect(Math.max(...longs('marathon', 42.195, 3))).toBeGreaterThanOrEqual(24);
  const l = longs('half', 21.0975, 2);
  l.forEach((x, i) => { if (i > 0) expect(x - Math.max(...l.slice(0, i))).toBeLessThanOrEqual(2); });
});

test('short goals carry no marathon fuel advice; trail gets hills', () => {
  const ten = make('10k', 10, PEOPLE[3].f, 4, false).weeks.flatMap((w) => w.sessions);
  expect(ten.some((s) => s.note.includes('60 g'))).toBe(false);
  const trail = make('trail', 20, PEOPLE[3].f, 4, false, 600).weeks.flatMap((w) => w.sessions);
  expect(trail.some((s) => s.note.includes('bergop'))).toBe(true);
});

test('too little time gives a warning with an alternative', () => {
  const fit = PEOPLE[0].f;
  const tr = planTrack({ raceDate: '2027-02-01', distanceKm: 10, kind: '10k' }, fit, 3, 8);
  expect(tr.warnings.join(' ')).toMatch(/Start to Run/);
  const weeks = buildPlan({ raceDate: '2027-01-31', distanceKm: 10, kind: '10k', name: '10 km' }, fit, avail(3), TODAY);
  expect(weeks.flatMap((w) => w.sessions).find((s) => s.type === 'race')!.note).toMatch(/Galloway/);
});

test('levels', () => {
  const lv = (f: Fitness): TrainLevel => planTrack({ raceDate: '2099-01-01', distanceKm: 10, kind: '10k' }, f, 3, 0).level;
  expect(lv(PEOPLE[1].f)).toBe('starter');
  expect(lv(PEOPLE[4].f)).toBe('advanced');
});
