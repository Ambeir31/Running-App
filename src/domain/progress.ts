import { realisticTimeMin, vdotFromRace } from './fitness';
import { Fitness, Goal, RunLog, Session, Week } from './types';

const DAY = 86400000;
const t = (d: string) => new Date(d + 'T00:00:00Z').getTime();
const addDays = (d: string, n: number) => new Date(t(d) + n * DAY).toISOString().slice(0, 10);
export const keyOf = (s: { origDate?: string; date: string; type: string }) => `${s.origDate ?? s.date}|${s.type}`;

export interface WeekProgress { start: string; planned: number; done: number; current: boolean; future: boolean }
export interface Milestone { label: string; done: boolean }
export interface Progress {
  totalWeeks: number; weekNumber: number; weeksLeft: number; daysLeft: number;
  dueRuns: number; doneRuns: number; completionPct: number; timePct: number;
  plannedKmToDate: number; doneKmToDate: number;
  weekly: WeekProgress[];
  longestDone: number; longTarget: number;
  startPredMin: number; nowPredMin: number; targetMin?: number;
  milestones: Milestone[];
  easyShare: number; // planned easy share of km, 0..1
}

const runType = (s: Session) => s.km > 0 && s.type !== 'strength' && s.type !== 'race';

/** Distance milestones that fit the goal: 30 min non-stop for Start to Run, 3-5 km for a 5 km, up to 30 km for a marathon. */
export function milestoneMarks(goal: Goal): number[] {
  const d = goal.distanceKm;
  if (goal.kind === 'start') return [];
  if (d <= 7) return [3, 4, 5];
  if (d <= 12) return [5, 8, 10];
  if (d <= 25) return [10, 15, 18];
  return [20, 25, 30];
}

/** Progress against the goal. Runs are matched on the planned session key; extra logs still count for volume. */
export function computeProgress(args: { weeks: Week[]; logs: Record<string, RunLog>; goal: Goal; fitness: Fitness; today: string }): Progress {
  const { weeks, logs, goal, fitness, today } = args;
  const all = weeks.flatMap((w) => w.sessions);
  const due = all.filter((s) => runType(s) && s.date < today);
  const doneDue = due.filter((s) => logs[keyOf(s)]);
  const logList = Object.values(logs);

  const curIdx = Math.max(0, weeks.findIndex((w) => w.start <= today && today < addDays(w.start, 7)));
  const weekly: WeekProgress[] = weeks.map((w, i) => {
    const end = addDays(w.start, 7);
    const done = logList.filter((l) => l.date >= w.start && l.date < end).reduce((a, l) => a + l.km, 0);
    return { start: w.start, planned: w.targetKm, done: Math.round(done * 100) / 100, current: i === curIdx, future: w.start > today };
  });

  const plannedKmToDate = due.reduce((a, s) => a + s.km, 0);
  const doneKmToDate = logList.filter((l) => l.date <= today).reduce((a, l) => a + l.km, 0);
  const longestDone = Math.max(0, ...logList.filter((l) => l.date <= today && l.key.endsWith('|long')).map((l) => l.km));
  const longTarget = Math.max(0, ...all.filter((s) => s.type === 'long').map((s) => s.km));

  // Prediction now: volume/long-run from the last 4 weeks of logs (never below the starting level once a few runs exist),
  // plus VDOT from logged races.
  const recent = logList.filter((l) => l.date <= today && t(today) - t(l.date) <= 28 * DAY);
  const recentWeekly = recent.reduce((a, l) => a + l.km, 0) / 4;
  const recentLong = Math.max(0, ...recent.map((l) => l.km));
  const weeklyNow = recent.length >= 3 ? Math.max(fitness.weeklyKm, recentWeekly) : fitness.weeklyKm;
  const longNow = Math.max(fitness.longestRunKm, recentLong);
  let vdot = fitness.vdot ?? 45;
  logList.filter((l) => l.key.endsWith('|race') && l.km >= 3 && l.minutes > 0).forEach((l) => { vdot = Math.max(vdot, vdotFromRace(l.km * 1000, l.minutes)); });
  const startPredMin = realisticTimeMin(fitness.vdot ?? 45, goal.distanceKm, fitness.weeklyKm, fitness.longestRunKm);
  const nowPredMin = Math.min(startPredMin, realisticTimeMin(vdot, goal.distanceKm, weeklyNow, longNow));

  const first = weeks[0]?.start ?? today;
  const total = Math.max(1, t(goal.raceDate) - t(first));
  const timePct = Math.min(1, Math.max(0, (t(today) - t(first)) / total));

  const longestAny = Math.max(0, ...logList.filter((l) => l.date <= today).map((l) => l.km));
  const longestMin = Math.max(0, ...logList.filter((l) => l.date <= today && !l.key.endsWith('|strength')).map((l) => l.minutes));
  const hasStart = weeks.some((w) => w.phase === 'start');
  const milestones: Milestone[] = [
    ...(hasStart ? [10, 20, 30].map((m) => ({ label: `${m} min aan één stuk gelopen`, done: longestMin >= m })) : []),
    ...milestoneMarks(goal).map((k) => ({ label: `${k} km in één loop`, done: Math.max(longestDone, longestAny) >= k })),
    { label: 'Eerste herstelweek volbracht', done: weekly.some((w, i) => i > 0 && !w.future && w.planned < weekly[i - 1].planned * 0.92 && w.done > 0) },
    { label: `${Math.round(weeks[Math.floor(weeks.length / 2)]?.targetKm ?? 0)} km in een week`, done: weekly.some((w) => w.done >= (weeks[Math.floor(weeks.length / 2)]?.targetKm ?? 1e9)) },
  ];

  const planKm = all.filter(runType);
  const easyKm = planKm.filter((s) => s.type === 'easy' || s.type === 'long').reduce((a, s) => a + s.km, 0);
  const planKmTot = planKm.reduce((a, s) => a + s.km, 0) || 1;

  return {
    totalWeeks: weeks.length, weekNumber: curIdx + 1, weeksLeft: Math.max(0, weeks.length - curIdx - 1),
    daysLeft: Math.round((t(goal.raceDate) - t(today)) / DAY),
    dueRuns: due.length, doneRuns: doneDue.length, completionPct: due.length ? doneDue.length / due.length : 0, timePct,
    plannedKmToDate: Math.round(plannedKmToDate), doneKmToDate: Math.round(doneKmToDate * 10) / 10,
    weekly, longestDone, longTarget, startPredMin, nowPredMin, targetMin: goal.targetTimeMin,
    milestones, easyShare: easyKm / planKmTot,
  };
}
