import { analyzeIntake, defaultIntake, intakeToProfile, levelOf, stepProblem } from './intake';
import { buildPlan } from './planner';
import { fitnessOf, normalize } from '../state/profiles';

const TODAY = '2026-12-07';

test('a complete beginner with a 10 km goal gets Start to Run first, then the build-up', () => {
  const i = { ...defaultIntake(), age: 40, goalKind: '10k' as const, distanceKm: 10 };
  const a = analyzeIntake(i, TODAY);
  expect(a.track.segments[0].kind).toBe('start');
  expect(a.track.segments.some((x) => x.kind === 'build')).toBe(true);
  const stored = normalize(intakeToProfile(i, TODAY), TODAY);
  const weeks = buildPlan(stored.goal, fitnessOf(stored), stored.avail, stored.planStart);
  expect(weeks[0].sessions.some((s) => s.type === 'runwalk')).toBe(true);
  expect(weeks.flatMap((w) => w.sessions).some((s) => s.type === 'race' && s.km === 10)).toBe(true);
  expect(stored.goal.raceDate > TODAY).toBe(true);
});

test('levels from experience and volume', () => {
  const base = { ...defaultIntake(), continuous: 45, experience: 'gt2y' as const, sessions: 5, weeklyKm: 50, longestKm: 20 };
  expect(levelOf(base)).toBe('experienced');
  expect(levelOf({ ...base, weeklyKm: 25 })).toBe('recreational');
  expect(levelOf({ ...base, experience: 'lt6m' })).toBe('beginner');
  expect(levelOf({ ...base, continuous: 10 })).toBe('beginner');
});

test('PAR-Q yes, BMI over 30, little sleep make the plan careful', () => {
  const ok = { ...defaultIntake(), continuous: 45, experience: '6to24m' as const, sessions: 3, weeklyKm: 25, longestKm: 10, age: 35 };
  expect(analyzeIntake(ok, TODAY).careful).toBe(false);
  expect(analyzeIntake({ ...ok, parq: [true, false, false, false, false, false, false] }, TODAY).parqYes).toBe(true);
  expect(analyzeIntake({ ...ok, heightCm: 170, weightKg: 95 }, TODAY).reasons).toContain('BMI boven 30');
  const sleepy = analyzeIntake({ ...ok, sleep: 'lt6', stress: 'high' }, TODAY);
  expect(sleepy.careful).toBe(true);
  expect(sleepy.recovery).toBeLessThan(1);
});

test('without a watch the plan steers on feel; max HR from Tanaka', () => {
  const i = { ...defaultIntake(), age: 50, hrWatch: false };
  expect(analyzeIntake(i, TODAY).maxHr).toBe(173);
  const stored = normalize(intakeToProfile(i, TODAY), TODAY);
  expect(fitnessOf(stored).maxHr).toBeUndefined();
});

test('steps validate the minimum data', () => {
  const i = defaultIntake();
  expect(stepProblem('you', i, TODAY)).not.toBe('');
  expect(stepProblem('you', { ...i, age: 30 }, TODAY)).toBe('');
  expect(stepProblem('running', { ...i, continuous: 45 }, TODAY)).not.toBe('');
  expect(stepProblem('goal', { ...i, dateMode: 'date', date: '2026-01-01' }, TODAY)).not.toBe('');
  expect(stepProblem('goal', { ...i, ambition: 'time' }, TODAY)).not.toBe('');
});
