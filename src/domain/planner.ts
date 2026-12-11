import { Availability, Fitness, Goal, Session, Week } from './types';
import { fmtPace, predictTimeMin, trainingPaces } from './fitness';
import { hrZones } from './hrzones';
import { routinesFor } from './strength';
import { effortKm, levelOf, longGoalFor, taperWeeksFor } from './programs';
import { gallowayAdvice, stageSession, startToRunWeeks, STAGES } from './startToRun';

const DAY = 86400000;
const BEGINNER_PACE = 7.2;
/** Low volumes in half km (3.5 km), otherwise whole km. */
const rk = (x: number) => (x < 8 ? Math.round(x * 2) / 2 : Math.round(x));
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

/** Run days of a week: evenly spread; with only two, one mid-week and one at the end so the hard days are far apart. */
function spreadRuns<T>(items: T[], n: number): T[] {
  if (n === 2 && items.length > 2) return [items[Math.floor((items.length - 1) * 0.4)], items[items.length - 1]];
  return spread(items, n);
}

export interface Profile { taperWeeks: number; longRunCap: number; peakKmCap: number; minWeeks: number; longShare: number }

/** Training profile by race distance (km) and number of run days per week (fewer days = lower sensible peak). */
export function profileFor(distanceKm: number, runDays = 7): Profile {
  const f = runDays >= 6 ? 1 : runDays === 5 ? 0.85 : runDays === 4 ? 0.725 : runDays === 3 ? 0.6 : 0.45;
  const base = distanceKm <= 7 ? { taperWeeks: 1, longRunCap: 14, peakKmCap: 45, minWeeks: 6 }
    : distanceKm <= 12 ? { taperWeeks: 1, longRunCap: 18, peakKmCap: 55, minWeeks: 8 }
    : distanceKm <= 25 ? { taperWeeks: 2, longRunCap: 24, peakKmCap: 65, minWeeks: 10 }
    : { taperWeeks: 3, longRunCap: 32, peakKmCap: 80, minWeeks: 12 };
  // With 5+ run days the long run takes a smaller share of the week (the fifth day is a short easy run).
  return { ...base, longShare: runDays >= 5 ? 0.36 : runDays <= 2 ? 0.6 : runDays === 3 ? 0.5 : 0.45, peakKmCap: Math.round(base.peakKmCap * f), longRunCap: distanceKm > 25 && runDays <= 4 ? 26 : base.longRunCap };
}

/** Share of peak volume in a taper week; `weeksLeft` counts the race week as 1. */
function taperFactor(weeksLeft: number): number {
  return weeksLeft >= 3 ? 0.75 : weeksLeft === 2 ? 0.6 : 0.4;
}

type Paces = ReturnType<typeof trainingPaces>;

/**
 * The full plan: optional Start to Run (run/walk until 30 min non-stop) followed by the
 * distance build-up for this goal and level, ending with the taper and the race.
 */
export function buildPlan(goal: Goal, fitness: Fitness, avail: Availability, today: string): Week[] {
  const race = parse(goal.raceDate);
  const first = mondayOf(parse(today));
  const totalWeeks = Math.max(1, Math.ceil((race.getTime() - first.getTime()) / (7 * DAY)));
  const level = levelOf(fitness);
  const days = avail.maxRunDays ?? 5;
  const careful = !!fitness.careful || days <= 2;
  const stages = goal.kind === 'start' || level === 'starter' ? startToRunWeeks(fitness.continuousMin ?? 60, careful) : [];
  const strUse = goal.kind === 'start' ? Math.min(stages.length, totalWeeks) : Math.min(stages.length, totalWeeks - 1);
  if (strUse === 0) return buildDistance(goal.kind === 'start' ? { ...goal, kind: '5k', distanceKm: 5 } : goal, { ...fitness, level: level === 'starter' ? 'novice' : level }, avail, today);

  const weeks: Week[] = [];
  const start = parse(today);
  for (let i = 0; i < strUse; i++) {
    const wStart = new Date(first.getTime() + i * 7 * DAY);
    const dates = Array.from({ length: 7 }, (_, o) => new Date(wStart.getTime() + o * DAY)).filter((d) => d >= start && d <= race && !unavailable(d, avail) && avail.runDays.includes(d.getUTCDay()));
    // Start to Run: 3 sessions a week (2 allowed), always with a rest day in between.
    const runDays = spaced(dates, Math.min(3, days));
    const lastWeek = i === strUse - 1;
    const sessions: Session[] = runDays.map((d, k) => stageSession(iso(d), stages[i], lastWeek && k === runDays.length - 1 && goal.kind === 'start'));
    addStrength(sessions, Array.from({ length: 7 }, (_, o) => new Date(wStart.getTime() + o * DAY)).filter((d) => d >= start && d <= race && !unavailable(d, avail)), avail, race, [], i, 'start');
    sessions.sort((a, b) => a.date.localeCompare(b.date));
    weeks.push({ start: iso(wStart), phase: 'start', targetKm: Math.round(sessions.reduce((a, x) => a + (x.type === 'runwalk' ? x.km : 0), 0)), sessions });
  }
  const finished = stages[strUse - 1] === STAGES.length - 1;
  if (goal.kind === 'start' && strUse === totalWeeks) return weeks;
  const next = iso(new Date(first.getTime() + strUse * 7 * DAY));
  // After Start to Run: 30 min non-stop, ~3 × 4 km a week.
  const after: Fitness = { ...fitness, level: 'novice', continuousMin: finished ? 30 : fitness.continuousMin, weeklyKm: Math.max(fitness.weeklyKm, Math.round(Math.min(3, days) * 30 / BEGINNER_PACE)), longestRunKm: Math.max(fitness.longestRunKm, 4) };
  const rest = buildDistance(goal.kind === 'start' ? { ...goal, kind: '5k', distanceKm: 5 } : goal, after, avail, next, finished ? undefined : stages[strUse - 1]);
  return [...weeks, ...rest];
}

/** Pick n days with at least one day between them (as far as possible). */
function spaced(dates: Date[], n: number): Date[] {
  for (let gap = 2; gap >= 1; gap--) {
    const out: Date[] = [];
    // Prefer starting so that the last pick is late in the week (weekend).
    for (let i = dates.length - 1; i >= 0 && out.length < n; i--) {
      if (out.every((o) => Math.abs(o.getTime() - dates[i].getTime()) >= gap * DAY)) out.unshift(dates[i]);
    }
    if (out.length >= Math.min(n, dates.length) || gap === 1) return out.sort((a, b) => a.getTime() - b.getTime());
  }
  return [];
}

function buildDistance(goal: Goal, fitness: Fitness, avail: Availability, today: string, unfinishedStage?: number): Week[] {
  const race = parse(goal.raceDate);
  const first = mondayOf(parse(today));
  const start = parse(today);
  const totalWeeks = Math.max(1, Math.ceil((race.getTime() - first.getTime()) / (7 * DAY)));
  const ek = effortKm(goal);
  const runDaysMax = avail.maxRunDays ?? 5;
  const baseProfile = profileFor(ek, runDaysMax);
  const level = fitness.level ?? 'intermediate';
  const novice = level === 'novice' || level === 'starter';
  const profile = { ...baseProfile, taperWeeks: taperWeeksFor(goal.distanceKm) };
  const careful = !!fitness.careful;
  const foundation = careful || novice ? 4 : 3;
  const recovery = Math.max(0.8, Math.min(1, fitness.recovery ?? 1));
  const buildWeeks = Math.max(1, totalWeeks - profile.taperWeeks - 1);
  // Growth ~10%/week (8% when careful, less with poor recovery), the peak limited by distance, run days and time.
  const growth = 1 + (careful ? 0.08 : 0.1) * recovery;
  const longGoal = Math.min(profile.longRunCap, longGoalFor(ek, level, runDaysMax));
  // Volume needed to carry that long run, and what ~70% of the build weeks of growth can reach.
  const neededPeak = longGoal / profile.longShare;
  const reachable = Math.max(fitness.weeklyKm, 10) * growth ** Math.max(0, buildWeeks * 0.7);
  // Fewer run days than the current volume needs: the week shrinks to what those days hold.
  const startKm = Math.min(fitness.weeklyKm, profile.peakKmCap);
  const peakKm = Math.max(startKm, Math.min(profile.peakKmCap * (careful ? 0.85 : 1) * (0.85 + 0.15 * recovery), Math.max(fitness.weeklyKm * 1.8, Math.min(reachable, neededPeak))));
  const longStep = careful ? 1 : level === 'advanced' ? 2 : 1.5;
  const trail = goal.kind === 'trail';
  const sideRaces = [...(goal.sideRaces ?? []), { date: goal.raceDate, name: goal.name ?? 'Doelwedstrijd', km: goal.distanceKm, priority: 'B' as const }];
  const sideSet = new Map(sideRaces.map((r) => [r.date, r]));
  const sides = sideRaces.filter((r) => r.date !== goal.raceDate);
  const sideDates = sides.map((r) => parse(r.date));
  const nearSide = (d: Date, before: number, after: number) => sideDates.some((r) => d.getTime() >= r.getTime() - before * DAY && d.getTime() <= r.getTime() + after * DAY);

  const paces = fitness.vdot ? trainingPaces(fitness.vdot) : undefined;
  const hr = fitness.maxHr ? hrZones(fitness.maxHr) : undefined;
  // Race pace used for pace work: the target time if set, otherwise what the fitness predicts.
  const goalPace = goal.targetTimeMin ? goal.targetTimeMin / goal.distanceKm : fitness.vdot ? predictTimeMin(fitness.vdot, goal.distanceKm * 1000) / goal.distanceKm : undefined;
  const weeks: Week[] = [];
  // Start from the real volume; someone who runs 30 min non-stop can do ~3 km runs.
  let km = Math.max(startKm, Math.min(10, Math.min(3, runDaysMax) * 3));
  let prevHard: string | undefined;
  let strengthIdx = 0;
  let lastFullLong = fitness.longestRunKm;
  let peakLong = fitness.longestRunKm;
  let prevRaceLast = false;
  let qCount = 0;

  for (let i = 0; i < totalWeeks; i++) {
    const wStart = new Date(first.getTime() + i * 7 * DAY);
    const wEnd = new Date(wStart.getTime() + 6 * DAY);
    const weeksLeft = totalWeeks - i;
    const phase: Week['phase'] =
      weeksLeft <= profile.taperWeeks ? 'taper' : weeksLeft <= profile.taperWeeks + 3 ? 'peak' : i < totalWeeks / 3 ? 'base' : 'build';

    const raceInWeek = sideDates.some((r) => r >= wStart && r <= wEnd);
    const raceLastWeek = sideDates.some((r) => r.getTime() + 7 * DAY >= wStart.getTime() && r < wStart);
    const returnWeek = prevRaceLast && !raceInWeek && !raceLastWeek;
    prevRaceLast = raceLastWeek;
    const recoveryWeek = (i + 1) % 4 === 0 && phase !== 'taper';
    // Volume grows ~10% per week; it pauses around side races and in the week back after them.
    if (i > 0 && !recoveryWeek && !raceInWeek && !raceLastWeek && !returnWeek && phase !== 'taper') km = Math.min(peakKm, km * growth);
    const planned = phase === 'taper' ? peakKm * taperFactor(weeksLeft) : recoveryWeek ? km * 0.8 : km;
    // The side race counts as (part of) this week's volume: race week 85%, week after 75%, week back 92%.
    const weekKm = planned * (raceInWeek ? 0.85 : raceLastWeek ? 0.75 : returnWeek ? 0.92 : 1);
    const raceKmThisWeek = sides.filter((r) => parse(r.date) >= wStart && parse(r.date) <= wEnd).reduce((a, r) => a + r.km, 0);
    const trainKm = Math.max(raceInWeek ? 6 : 0, weekKm - raceKmThisWeek);

    const week = Array.from({ length: 7 }, (_, o) => new Date(wStart.getTime() + o * DAY)).filter(
      (d) => d >= start && d <= race && !unavailable(d, avail)
    );
    const finalWeek = weeksLeft === 1;
    const isBlockedForRun = (d: Date) => nearSide(d, 2, 1);

    const sessions: Session[] = [];
    week.forEach((d) => {
      const r = sideSet.get(iso(d));
      if (r) {
        const main = iso(d) === goal.raceDate;
        const advice = !main && r.km >= 10 ? '. Loop op gevoel (inspanning 6-7 op 10), wandel steile klimmen en rem bergaf soepel: veel excentrische belasting'
          : main && unfinishedStage !== undefined ? `. ${gallowayAdvice(unfinishedStage)}`
            : main && novice && ek >= 21 ? `. ${gallowayAdvice(STAGES.length - 1)}`
              : main && trail ? '. Loop op gevoel, wandel steile klimmen (power hiking) en daal soepel met korte pasjes' : '';
        sessions.push({ date: iso(d), type: 'race', km: r.km, note: `${r.name} (${main ? 'A' : r.priority}-wedstrijd)${advice}` });
      }
    });

    const raceDays = new Set(sessions.map((s) => s.date));
    const runCandidates = week.filter((d) => avail.runDays.includes(d.getUTCDay()) && !raceDays.has(iso(d)) && !isBlockedForRun(d));
    if (finalWeek) {
      sessions.push(...finalWeekRuns(runCandidates, race, trainKm, paces, hr, goalPace, runDaysMax));
    } else {
      // Advanced with 5-6 days: Mon, Tue, (Wed), Thu, Sat, Sun so the two quality days (Tue, Thu) have rest around them.
      const pattern = level === 'advanced' && !careful && runCandidates.length === 7 ? ({ 5: [0, 1, 3, 5, 6], 6: [0, 1, 2, 3, 5, 6] } as Record<number, number[]>)[runDaysMax] : undefined;
      const runDays = pattern ? pattern.map((k) => runCandidates[k]) : spreadRuns(runCandidates, runDaysMax);
      const longBase = Math.max(fitness.longestRunKm, 0);
      sessions.push(...distribute({
        days: runDays, km: trainKm, phase, f: fitness, idx: i, weeksLeft, noQuality: raceInWeek || raceLastWeek, noLong: raceInWeek,
        paces, hr, profile, progress: i / buildWeeks, careful, foundation, recovery: recoveryWeek, returnWeek, goalPace, goalKm: ek, qIndex: qCount,
        level, longGoal, longStep, prevLong: lastFullLong, trail, prevHard, timeGoal: !!goal.targetTimeMin || goal.ambition === 'fast',
        longCap: returnWeek ? Math.min(lastFullLong, longBase * 0.95 + 0.001) : phase === 'taper' ? peakLong * (weeksLeft >= 3 ? 0.72 : weeksLeft === 2 ? 0.52 : 0.4) : Infinity,
      }));
      if (sessions.some((x) => (x.type === 'tempo' || x.type === 'interval') && !x.note.startsWith('Test'))) qCount++;
      const long = sessions.find((s) => s.type === 'long');
      if (long && !recoveryWeek && !raceLastWeek && !returnWeek) lastFullLong = long.km;
      if (long && phase !== 'taper') peakLong = Math.max(peakLong, long.km);
    }

    strengthIdx = addStrength(sessions, week, avail, race, sideDates, strengthIdx, phase);
    prevHard = [...sessions].reverse().find((x) => ['long', 'tempo', 'interval', 'race'].includes(x.type))?.date;

    sessions.sort((a, b) => a.date.localeCompare(b.date));
    const runKm = sessions.filter((s) => s.type !== 'strength' && s.date !== goal.raceDate).reduce((a, s) => a + s.km, 0);
    weeks.push({ start: iso(wStart), phase, targetKm: rk(runKm), sessions });
  }

  const last = weeks[weeks.length - 1];
  if (last && !last.sessions.some((s) => s.date === goal.raceDate)) {
    last.sessions.push({ date: goal.raceDate, type: 'race', km: goal.distanceKm, note: `${goal.name ?? 'Doelwedstrijd'} (A-wedstrijd)` });
  }
  return weeks;
}

/**
 * Strength: on rest days where possible; never on/before a hard run, never the last 3 days before the race;
 * no leg work in the 2 weeks before the race nor around side races. Returns the next routine index.
 */
function addStrength(sessions: Session[], week: Date[], avail: Availability, race: Date, sideDates: Date[], strengthIdx: number, phase: Week['phase']): number {
  const nearSide = (d: Date, before: number, after: number) => sideDates.some((r) => d.getTime() >= r.getTime() - before * DAY && d.getTime() <= r.getTime() + after * DAY);
  const hardDates = new Set(sessions.filter((s) => ['long', 'tempo', 'interval', 'race'].includes(s.type)).map((s) => s.date));
  const runDates = new Set(sessions.filter((s) => s.km > 0).map((s) => s.date));
  const dayAfter = (d: Date) => iso(new Date(d.getTime() + DAY));
  const strengthOk = week.filter((d) => !hardDates.has(iso(d)) && !hardDates.has(dayAfter(d)) && !nearSide(d, 1, 0) && !(d.getTime() >= race.getTime() - 3 * DAY));
  const rest = strengthOk.filter((d) => !runDates.has(iso(d)));
  const perWeek = Math.max(0, avail.strengthPerWeek ?? 2);
  const nStrength = phase === 'taper' ? Math.min(1, perWeek) : perWeek;
  const routines = routinesFor(avail.strengthFocus);
  const pool = rest.length >= nStrength ? rest : [...strengthOk.filter((d) => runDates.has(iso(d)) && !rest.includes(d)), ...rest].sort((a, b) => a.getTime() - b.getTime());
  (nStrength > 0 ? spread(pool, nStrength) : []).forEach((d) => {
    const at = (o: number) => iso(new Date(d.getTime() + o * DAY));
    const typesOn = (day: string) => sessions.filter((x) => x.date === day).map((x) => x.type);
    const hardSoon = [1, 2].some((o) => typesOn(at(o)).includes('long')) || typesOn(at(1)).some((t) => t === 'tempo' || t === 'interval' || t === 'race');
    const lightOnly = d.getTime() >= race.getTime() - 14 * DAY || nearSide(d, 3, 3) || hardSoon;
    let idx = strengthIdx++;
    // Light-only moments skip leg work: take the next routine without it (none left = no session).
    if (lightOnly) { let t = 0; while (t++ < routines.length && routines[idx % routines.length].legs) idx++; }
    const rt = routines[idx % routines.length];
    if (lightOnly && rt.legs) return;
    sessions.push({ date: iso(d), type: 'strength', km: 0, note: rt.name, exercises: rt.exercises });
  });
  return strengthIdx;
}

/** Race week: short runs, a few reps at race pace, and a short shakeout the day before. No long run. */
function finalWeekRuns(cands: Date[], race: Date, km: number, paces: Paces | undefined, hr: ReturnType<typeof hrZones> | undefined, goalPace: number | undefined, maxDays: number): Session[] {
  const byOffset = [6, 4, 2, 1].map((o) => cands.find((d) => Math.round((race.getTime() - d.getTime()) / DAY) === o)).filter((d): d is Date => !!d);
  const days = (byOffset.length >= 3 ? byOffset : spread(cands, maxDays)).slice(-Math.min(4, maxDays));
  if (days.length === 0) return [];
  const w = [3, 3, 2, 1.5].slice(4 - days.length);
  const tot = w.reduce((a, b) => a + b, 0);
  const easyRange: [number, number] | undefined = paces ? [paces.easy, paces.easy * 1.1] : undefined;
  return days.map((d, k) => {
    const kmK = Math.max(2, rk((km * w[k]) / tot));
    const lastDay = k === days.length - 1;
    const note = lastDay ? 'Shakeout + 4 steigerungen (korte versnellingen)' : k === 1 && goalPace ? `Rustig + 4×1 min op wedstrijdtempo (${fmtPace(goalPace)}/km), 2 min rustig tussen` : 'Rustige duurloop';
    return { date: iso(d), type: 'easy' as const, km: kmK, note, paceRange: easyRange, hrCeiling: hr?.easyCeiling };
  });
}

interface Ctx {
  days: Date[]; km: number; phase: Week['phase']; f: Fitness; idx: number; weeksLeft: number; noQuality: boolean; noLong: boolean;
  paces: Paces | undefined; hr: ReturnType<typeof hrZones> | undefined; profile: Profile; progress: number; recovery: boolean;
  returnWeek: boolean; goalPace: number | undefined; goalKm: number; longCap: number; qIndex: number; careful: boolean; foundation: number;
  level: string; longGoal: number; longStep: number; prevLong: number; trail: boolean; prevHard?: string; timeGoal: boolean;
}

type QKind = 'tempo' | 'interval' | 'fartlek' | 'hills';

/** A defined quality session: warm-up, main set with pace and recovery, cool-down. The km match the description. */
function qualitySession(kind: QKind, km: number, paces: Paces | undefined, progress = 0, hrRange?: string): { note: string; pace?: [number, number]; type: 'tempo' | 'interval'; km: number } {
  const wc = km >= 11 ? 2 : km >= 7 ? 1.5 : 1;
  const main = Math.max(2, km - 2 * wc);
  const total = rk(2 * wc + main);
  const fmt = (m?: number) => (m ? `${fmtPace(m)}/km` : 'tempo naar gevoel');
  if (kind === 'hills') {
    const reps = Math.max(5, Math.min(10, Math.round(main * 1.6)));
    return { type: 'interval', km: total, note: `${wc} km inlopen · ${reps}× 60-90 s bergop op inspanning 8/10 (korte pasjes, rechtop), rustig terug wandelen/joggen · oefen ook stevig wandelen bergop (power hiking) · ${wc} km uitlopen` };
  }
  if (kind === 'interval') {
    if (main < 4) {
      const reps = Math.max(4, Math.min(8, Math.round(main / 0.55)));
      return { type: 'interval', km: total, pace: paces ? [paces.interval, paces.interval * 1.03] : undefined, note: `${wc} km inlopen · ${reps}× 400 m op ${fmt(paces?.interval)}, 90 s rustig jog tussen · ${wc} km uitlopen (piste aanbevolen)` };
    }
    const reps = Math.max(3, Math.min(6, Math.floor(main / 1.25)));
    return { type: 'interval', km: total, pace: paces ? [paces.interval, paces.interval * 1.03] : undefined, note: `${wc} km inlopen · ${reps}× 1000 m op ${fmt(paces?.interval)}, 2 min rustig jog tussen · ${wc} km uitlopen (piste aanbevolen)` };
  }
  if (kind === 'fartlek') {
    const reps = Math.max(4, Math.min(8, Math.round(main * 1.2)));
    return { type: 'tempo', km: total, pace: paces ? [paces.tempo, paces.tempo * 1.04] : undefined, note: `${wc} km inlopen · ${reps}× 1 à 2 min vlot (${fmt(paces?.tempo)}) / even lang rustig · ${wc} km uitlopen (speels, geen piste nodig)` };
  }
  // Progression: 2 blocks first, 3 shorter-rest blocks later in the build (e.g. 3×3 km -> 3×4 km as the session grows).
  const blocks = main >= 7.5 && progress >= 0.45 ? 3 : main >= 6 ? 2 : 1;
  const b = Math.round((main / blocks) * 2) / 2;
  return { type: 'tempo', km: total, pace: paces ? [paces.tempo, paces.tempo * 1.03] : undefined, note: `${wc} km inlopen · ${blocks}× ${b} km op ${fmt(paces?.tempo)} (${hrRange ? `hartslag ±${hrRange} bpm, ` : ''}pittig maar beheerst: je zegt nog korte zinnen)${blocks > 1 ? ', 2 min rustig tussen de blokken' : ''} · ${wc} km uitlopen` };
}

function distribute(c: Ctx): Session[] {
  const { km, phase, f, idx, paces, hr, profile } = c;
  let days = c.days;
  if (days.length === 0) return [];
  const sessions: Session[] = [];
  const novice = c.level === 'novice' || c.level === 'starter';
  // The long run grows towards the goal's long run by the end of the build, at most `longStep` km a week.
  const longTarget = Math.min(f.longestRunKm + (c.longGoal - f.longestRunKm) * Math.min(1, c.progress), Math.max(f.longestRunKm, c.prevLong) + c.longStep);
  const rawLong = Math.max(Math.min(f.longestRunKm, c.longGoal), km * (days.length <= 2 ? 0.5 : 0.35), longTarget) * (c.recovery ? 0.75 : 1);
  // Never longer than ~2h50 at easy pace: beyond 3 hours the injury risk outweighs the gain.
  const timeCap = paces ? 170 / (paces.easy * 1.05) : Infinity;
  const longKm = c.noLong || days.length < 2 ? 0 : Math.min(profile.longRunCap, km * profile.longShare, rawLong, c.longCap, timeCap);
  // Low volume: fewer, longer runs (each at least ~3 km) instead of many tiny ones.
  while (days.length > 2 && (km - longKm) / (days.length - 1) < 3) days = [...days.slice(0, Math.floor((days.length - 1) / 2)), ...days.slice(Math.floor((days.length - 1) / 2) + 1)];
  // Quality work starts after the foundation weeks (easy + strides) and continues, shorter, in the taper.
  const testWeek = c.goalKm >= 21 && !novice && c.weeksLeft === profile.taperWeeks + 6 && !c.recovery && !c.noQuality;
  // With only two run days, the short run is a quality run every other week.
  const quality = !c.noQuality && days.length >= 2 && (days.length >= 3 || idx % 2 === 0) && idx >= c.foundation;
  const strides = !quality && !c.noQuality && idx < c.foundation && days.length >= 2 && phase !== 'taper';
  const hasLong = longKm > 0;
  const last = days[days.length - 1];
  const n = hasLong ? days.length - 1 : days.length;
  const remaining = Math.max(0, km - longKm);
  const easyRange: [number, number] | undefined = paces ? [paces.easy, paces.easy * 1.1] : undefined;
  const easyHr = hr?.easyCeiling;
  const late = phase === 'peak' || phase === 'taper';
  const qKind: QKind = c.returnWeek || novice || (c.careful && !late && c.qIndex % 2 === 1) ? 'fartlek'
    : c.trail && !late && c.qIndex % 2 === 0 ? 'hills'
      : late ? 'tempo' : c.qIndex % 2 === 1 ? 'interval' : 'tempo';
  const hrRange = hr ? `${Math.round(hr.z5[1] * 0.84)}-${Math.round(hr.z5[1] * 0.88)}` : undefined;
  const qIdx = Math.floor(n / 2);
  // Advanced runners with 5+ days get a second quality session on a day with rest around it.
  const dist = (a: Date, b: string) => Math.abs(a.getTime() - parse(b).getTime()) / DAY;
  const q2Idx = c.level === 'advanced' && quality && !c.careful && days.length >= 5 && phase !== 'taper' && !c.recovery && !testWeek
    ? days.findIndex((d, k) => k < n && k !== qIdx && Math.abs(k - qIdx) > 0 && dist(d, iso(days[qIdx])) > 1 && (!hasLong || dist(d, iso(last)) > 1) && (!c.prevHard || dist(d, c.prevHard) > 1))
    : -1;
  const mpHr = hr ? `${Math.round(hr.z5[1] * 0.76)}-${Math.round(hr.z5[1] * 0.835)}` : undefined;

  // Quality sessions first (their warm-up/cool-down sets a minimum), the easy runs share what is left.
  const isQ = (k: number) => quality && (k === qIdx || k === q2Idx);
  const per = remaining / n;
  const qKmOf = (k: number) => (testWeek && k === qIdx ? Math.max(9, rk(per)) : qualitySession(k === q2Idx ? 'interval' : qKind, rk(per), paces).km);
  const qIdxs = days.map((_, k) => k).filter((k) => k < n && isQ(k));
  const qTotal = qIdxs.reduce((a, k) => a + qKmOf(k), 0);
  const easyEach = n - qIdxs.length > 0 ? Math.max(0, remaining - qTotal) / (n - qIdxs.length) : 0;

  days.forEach((d, k) => {
    if (hasLong && d === last) {
      const mpWindow = !testWeek && c.goalKm >= 21 && c.timeGoal && !novice && c.goalPace && c.weeksLeft > profile.taperWeeks && c.weeksLeft <= profile.taperWeeks + 7 && longKm >= 16 && !c.returnWeek;
      const mp = mpWindow ? Math.min(c.recovery ? 8 : 14, Math.max(6, Math.round(longKm * 0.4))) : 0;
      let note = mp ? `Lange duurloop: rustig, de laatste ${mp} km op wedstrijdtempo (${fmtPace(c.goalPace as number)}/km${mpHr ? `; hartslag ${mpHr} bpm is daar normaal, de limiet van ${easyHr} geldt voor het rustige deel` : '; pittig maar beheerst'})` : 'Rustige lange duurloop';
      if (c.trail) note += '. Kies heuvelachtig of onverhard terrein: wandel steile stukken bergop (power hiking) en oefen soepel dalen met korte pasjes';
      if (longKm >= 18 && easyHr && !mp) note += `. Hartslag mag in het laatste derde licht oplopen (tot ~${easyHr + 6} bpm, cardiale drift)`;
      if (longKm >= 20) note += '. Oefen je wedstrijdbrandstof: 60 g koolhydraten per uur';
      else if (longKm >= 14) note += '. Neem water mee en oefen een gelletje of sportdrank';
      sessions.push({ date: iso(d), type: 'long', km: rk(longKm), note, paceRange: easyRange, hrCeiling: easyHr });
    } else if (quality && (k === qIdx || k === q2Idx)) {
      if (testWeek && k === qIdx) {
        const add = c.goalKm >= 30 ? '30 tot 40' : '15 tot 20';
        const name = c.goalKm >= 30 ? 'marathontempo' : 'halve-marathontempo';
        sessions.push({ date: iso(d), type: 'tempo', km: qKmOf(k), note: `Test: 5 km-tijdrit (2 km inlopen, 5 km vol maar gecontroleerd, rustig uitlopen). Richtlijn (Daniels/Riegel): ${name} ≈ je 5 km-tempo + ${add} s/km; met weinig volume eerder het trage einde. Ligt dat ver van je doeltempo, pas je doeltempo aan.`, paceRange: paces ? [paces.tempo, paces.tempo * 1.03] : undefined });
        return;
      }
      const kind: QKind = k === q2Idx ? (qKind === 'interval' || qKind === 'hills' ? 'tempo' : c.trail ? 'hills' : 'interval') : qKind;
      const q = qualitySession(kind, rk(per), paces, c.progress, hrRange);
      sessions.push({ date: iso(d), type: q.type, km: q.km, note: q.note, paceRange: q.pace });
    } else {
      const withStrides = (strides && k === qIdx) || (!strides && idx >= c.foundation && !c.noQuality && k === 0 && days.length >= 3 && phase !== 'taper');
      const hillsprint = idx === 1 && (c.goalKm >= 21 || c.trail) && !novice;
      sessions.push({ date: iso(d), type: 'easy', km: Math.max(2, rk(easyEach)), note: withStrides ? (hillsprint ? 'Rustige duurloop op een glooiend parcours + 6× 10 s heuvelsprint (steil, krachtig, wandel terug): bouwt kuit- en peeskracht en excentrische tolerantie op voor de latere lange lopen' : 'Rustige duurloop + 4-6 steigerungen (20 s vlot, volledig herstel)') : 'Rustige duurloop', paceRange: easyRange, hrCeiling: easyHr });
    }
  });
  return sessions;
}
