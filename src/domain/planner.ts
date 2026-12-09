import { Availability, Fitness, Goal, Session, Week } from './types';
import { trainingPaces } from './fitness';
import { hrZones } from './hrzones';
import { strengthRoutine } from './strength';

const DAY = 86400000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const parse = (s: string) => new Date(s + 'T00:00:00Z');
const mondayOf = (d: Date) => new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY);

const unavailable = (d: Date, a: Availability) => a.unavailable.some((r) => iso(d) >= r.from && iso(d) <= r.to);

/** Pick `n` days from the list, spread out as evenly as possible (keeps first and last). */
function spread<T>(items: T[], n: number): T[] {
  if (items.length <= n) return items;
  if (n <= 1) return [items[items.length - 1]];
  const out: T[] = [];
  for (let i = 0; i < n; i++) out.push(items[Math.round((i * (items.length - 1)) / (n - 1))]);
  return out;
}

export interface Profile { taperWeeks: number; longRunCap: number; peakKmCap: number; minWeeks: number }

/** Training profile by race distance (km). */
export function profileFor(distanceKm: number): Profile {
  if (distanceKm <= 7) return { taperWeeks: 1, longRunCap: 14, peakKmCap: 45, minWeeks: 6 };
  if (distanceKm <= 12) return { taperWeeks: 1, longRunCap: 18, peakKmCap: 55, minWeeks: 8 };
  if (distanceKm <= 25) return { taperWeeks: 2, longRunCap: 24, peakKmCap: 65, minWeeks: 10 };
  return { taperWeeks: 3, longRunCap: 32, peakKmCap: 80, minWeeks: 12 };
}

/** Share of peak volume in a taper week; `weeksLeft` counts the race week as 1. */
function taperFactor(weeksLeft: number): number {
  return weeksLeft >= 3 ? 0.75 : weeksLeft === 2 ? 0.6 : 0.4;
}

export function buildPlan(goal: Goal, fitness: Fitness, avail: Availability, today: string): Week[] {
  const race = parse(goal.raceDate);
  const first = mondayOf(parse(today));
  const start = parse(today);
  const totalWeeks = Math.max(1, Math.ceil((race.getTime() - first.getTime()) / (7 * DAY)));
  const profile = profileFor(goal.distanceKm);
  const peakKm = Math.max(fitness.weeklyKm, Math.min(profile.peakKmCap, fitness.weeklyKm * 1.8));
  const buildWeeks = Math.max(1, totalWeeks - profile.taperWeeks - 1);
  const sideRaces = [...(goal.sideRaces ?? []), { date: goal.raceDate, name: goal.name ?? 'Doelwedstrijd', km: goal.distanceKm, priority: 'B' as const }];
  const sideSet = new Map(sideRaces.map((r) => [r.date, r]));
  const sideDates = sideRaces.filter((r) => r.date !== goal.raceDate).map((r) => parse(r.date));

  const paces = fitness.vdot ? trainingPaces(fitness.vdot) : undefined;
  const hr = fitness.maxHr ? hrZones(fitness.maxHr) : undefined;
  const weeks: Week[] = [];
  let km = Math.max(fitness.weeklyKm, 10);
  let strengthIdx = 0;

  for (let i = 0; i < totalWeeks; i++) {
    const wStart = new Date(first.getTime() + i * 7 * DAY);
    const wEnd = new Date(wStart.getTime() + 6 * DAY);
    const weeksLeft = totalWeeks - i;
    const phase: Week['phase'] =
      weeksLeft <= profile.taperWeeks ? 'taper' : weeksLeft <= profile.taperWeeks + 3 ? 'peak' : i < totalWeeks / 3 ? 'base' : 'build';

    const raceInWeek = sideDates.some((r) => r >= wStart && r <= wEnd);
    const raceLastWeek = sideDates.some((r) => r.getTime() + 7 * DAY >= wStart.getTime() && r < wStart);
    // Base volume grows max +10%/week (not in week 0); recovery weeks dip without lowering the base.
    const recovery = (i + 1) % 4 === 0 && phase !== 'taper';
    if (i > 0 && !recovery && !raceInWeek && !raceLastWeek && phase !== 'taper') km = Math.min(peakKm, km * 1.1);
    const planned = phase === 'taper' ? peakKm * taperFactor(weeksLeft) : recovery ? km * 0.8 : km;

    // Side race handling: race week -25%, week after -20%, no quality work.
    const weekKm = planned * (raceInWeek ? 0.75 : raceLastWeek ? 0.8 : 1);

    const week = Array.from({ length: 7 }, (_, o) => new Date(wStart.getTime() + o * DAY)).filter(
      (d) => d >= start && d <= race && !unavailable(d, avail)
    );
    const isBlockedForRun = (d: Date) =>
      sideDates.some((r) => d.getTime() >= r.getTime() - 2 * DAY && d.getTime() <= r.getTime() + DAY) ||
      (d.getTime() >= race.getTime() - 2 * DAY && d.getTime() < race.getTime()); // rest in the two days before the main race

    const sessions: Session[] = [];

    // Races first.
    week.forEach((d) => {
      const r = sideSet.get(iso(d));
      if (r) sessions.push({ date: iso(d), type: 'race', km: r.km, note: `${r.name} (${r.priority}-wedstrijd)` });
    });

    // Run days: available weekdays, not blocked around side races, max N, spread evenly.
    const raceDays = new Set(sessions.map((s) => s.date));
    const runCandidates = week.filter((d) => avail.runDays.includes(d.getUTCDay()) && !raceDays.has(iso(d)) && !isBlockedForRun(d));
    const runDays = spread(runCandidates, avail.maxRunDays ?? 5);
    sessions.push(...distribute(runDays, weekKm, phase, fitness, i, raceInWeek || raceLastWeek, paces, hr, profile, i / buildWeeks, recovery, weeksLeft === 1));

    // Strength: 2-3x/week, never on race day, never the day before a hard run, not on a hard day.
    const hardDates = new Set(sessions.filter((s) => ['long', 'tempo', 'interval', 'race'].includes(s.type)).map((s) => s.date));
    const dayBefore = (d: Date) => iso(new Date(d.getTime() + DAY));
    const strengthDays = week.filter((d) => !hardDates.has(iso(d)) && !hardDates.has(dayBefore(d)));
    const nStrength = phase === 'taper' ? Math.min(1, avail.strengthPerWeek ?? 2) : avail.strengthPerWeek ?? 2;
    spread(strengthDays, nStrength).forEach((d) => {
      const rt = strengthRoutine(strengthIdx++);
      sessions.push({ date: iso(d), type: 'strength', km: 0, note: rt.name, exercises: rt.exercises });
    });

    sessions.sort((a, b) => a.date.localeCompare(b.date));
    weeks.push({ start: iso(wStart), phase, targetKm: Math.round(weekKm), sessions });
  }

  // The main goal race itself.
  const last = weeks[weeks.length - 1];
  if (last && !last.sessions.some((s) => s.date === goal.raceDate)) {
    last.sessions.push({ date: goal.raceDate, type: 'race', km: goal.distanceKm, note: goal.name ?? 'Doelwedstrijd' });
  }
  return weeks;
}

function distribute(
  days: Date[], km: number, phase: Week['phase'], f: Fitness, idx: number, noQuality: boolean,
  paces: ReturnType<typeof trainingPaces> | undefined, hr: ReturnType<typeof hrZones> | undefined,
  profile: Profile, progress: number, recovery: boolean, finalWeek: boolean
): Session[] {
  if (days.length === 0) return [];
  const sessions: Session[] = [];
  // The long run grows towards ~90% of the cap by the end of the build; never more than 45% of the week.
  const longTarget = f.longestRunKm + (profile.longRunCap * 0.9 - f.longestRunKm) * Math.min(1, progress);
  const rawLong = Math.max(f.longestRunKm, km * 0.35, longTarget) * (recovery ? 0.75 : 1);
  const longKm = noQuality && days.length < 3 ? 0 : Math.min(profile.longRunCap, km * 0.45, rawLong);
  // Quality work starts after 3 foundation weeks (easy running + strides) and continues, shorter, during the taper
  // (taper research: cut volume, keep intensity and frequency). Never in the race week itself.
  const quality = !noQuality && days.length >= 3 && idx >= 3 && !finalWeek;
  const strides = !quality && !noQuality && idx < 3 && days.length >= 3 && phase !== 'taper';
  const last = days[days.length - 1];
  const hasLong = longKm > 0;
  const n = hasLong ? days.length - 1 : days.length;
  const remaining = Math.max(0, km - longKm);
  const easyRange: [number, number] | undefined = paces ? [paces.easy, paces.easy * 1.1] : undefined;
  const easyHr = hr?.easyCeiling;

  days.forEach((d, k) => {
    if (hasLong && d === last) {
      sessions.push({ date: iso(d), type: 'long', km: Math.round(longKm), note: 'Rustige lange duurloop', paceRange: easyRange, hrCeiling: easyHr });
    } else if (quality && k === Math.floor(n / 2)) {
      const interval = idx % 2 === 0;
      sessions.push({
        date: iso(d), type: interval ? 'interval' : 'tempo', km: Math.round(remaining / n),
        note: interval ? 'Intervallen (piste aanbevolen)' : 'Tempoloop',
        paceRange: paces ? (interval ? [paces.interval, paces.interval * 1.03] : [paces.tempo, paces.tempo * 1.03]) : undefined,
      });
    } else {
      const withStrides = strides && k === Math.floor(n / 2);
      sessions.push({ date: iso(d), type: 'easy', km: Math.round(remaining / n), note: withStrides ? 'Rustige duurloop + 4-6 steigerungen (20 s vlot, volledig herstel)' : 'Rustige duurloop', paceRange: easyRange, hrCeiling: easyHr });
    }
  });
  return sessions;
}
