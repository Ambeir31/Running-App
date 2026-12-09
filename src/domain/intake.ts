import { Assessment } from './activities';
import { parseTime, vdotFromRace } from './fitness';
import { focusFor, Health, isCareful, Level, trainLevel } from './health';
import { planTrack, recommendedDate, Track } from './programs';
import { DEFAULT_FOCUS, StrengthFocus } from './strength';
import { Availability, Fitness, Goal, GOAL_PRESETS, GoalKind } from './types';

/**
 * The intake ("background check") at profile creation: who is this person, what do they want
 * and how do they want to get there. Minimum: age, PAR-Q, continuous running, current volume,
 * goal + date (or "pick one for me") and run days. Everything else refines the plan.
 */
export interface Intake {
  age?: number; heightCm?: number; weightKg?: number;
  /** PAR-Q+ 7 core questions; any "yes" → see a doctor first, careful plan. */
  parq: boolean[];
  /** Injuries in the last 12 months (complaint ids) and which of them still hurt. */
  injuries: string[]; injuryNow: string[];
  experience: 'never' | 'lt6m' | '6to24m' | 'gt2y' | 'restart';
  /** Minutes of non-stop running now: 0, 2 (<5), 10 (5-15), 20 (15-30), 45 (>30). */
  continuous: number;
  sessions: number; weeklyKm: number; longestKm: number;
  raceKm?: number; raceTime?: string;
  otherSport: string[]; otherHours: number;
  goalKind: GoalKind; distanceKm: number; goalName?: string; elevationM?: number;
  /** auto = the app picks a realistic date. */
  dateMode: 'date' | 'auto'; date?: string;
  ambition: 'finish' | 'time' | 'fast'; targetTime?: string;
  runDays: number; weekdays: number[];
  strengthPerWeek: number; focus: StrengthFocus[];
  sleep: 'lt6' | '6to7' | '7to8' | 'gt8'; stress: 'low' | 'mid' | 'high'; physicalJob: boolean;
  hrWatch: boolean; maxHr?: number;
  /** What imported runs (Garmin export) show about the current level. */
  data?: Assessment;
}

export const PARQ = [
  'Heeft een arts ooit gezegd dat je een hartaandoening of hoge bloeddruk hebt?',
  'Voel je pijn op de borst in rust, bij dagelijkse activiteiten of bij sporten?',
  'Verlies je je evenwicht door duizeligheid, of ben je het laatste jaar flauwgevallen?',
  'Heb je een andere chronische aandoening (bv. diabetes, astma, longziekte)?',
  'Neem je medicatie voor een chronische aandoening?',
  'Heb je een bot-, gewricht- of spierprobleem dat erger kan worden door meer te bewegen?',
  'Heeft een arts gezegd dat je enkel onder medisch toezicht mag sporten?',
];

export const EXPERIENCE: { id: Intake['experience']; label: string }[] = [
  { id: 'never', label: 'Nog nooit' }, { id: 'lt6m', label: 'Minder dan 6 maanden' }, { id: '6to24m', label: '6 maanden tot 2 jaar' },
  { id: 'gt2y', label: 'Meer dan 2 jaar' }, { id: 'restart', label: 'Herstart na een pauze' },
];
export const CONTINUOUS: { min: number; label: string }[] = [
  { min: 0, label: 'Nog niet' }, { min: 2, label: 'Minder dan 5 min' }, { min: 10, label: '5 tot 15 min' }, { min: 20, label: '15 tot 30 min' }, { min: 45, label: 'Meer dan 30 min' },
];
export const SPORTS = [
  { id: 'bike', label: 'Fietsen' }, { id: 'swim', label: 'Zwemmen' }, { id: 'team', label: 'Teamsport' }, { id: 'gym', label: 'Fitness' }, { id: 'walk', label: 'Wandelen' }, { id: 'other', label: 'Andere' },
];
export const SLEEP = [{ id: 'lt6', label: '< 6 u' }, { id: '6to7', label: '6-7 u' }, { id: '7to8', label: '7-8 u' }, { id: 'gt8', label: '> 8 u' }] as const;
export const STRESS = [{ id: 'low', label: 'Laag' }, { id: 'mid', label: 'Gemiddeld' }, { id: 'high', label: 'Hoog' }] as const;

export function defaultIntake(): Intake {
  return {
    parq: PARQ.map(() => false), injuries: [], injuryNow: [], experience: 'never', continuous: 0, sessions: 0, weeklyKm: 0, longestKm: 0,
    otherSport: [], otherHours: 0, goalKind: '10k', distanceKm: 10, dateMode: 'auto', ambition: 'finish',
    runDays: 3, weekdays: [0, 1, 2, 3, 4, 5, 6], strengthPerWeek: 1, focus: [...DEFAULT_FOCUS],
    sleep: '7to8', stress: 'mid', physicalJob: false, hrWatch: true,
  };
}

export const bmiOf = (i: Intake) => (i.heightCm && i.weightKg ? i.weightKg / (i.heightCm / 100) ** 2 : undefined);

/**
 * Level as it is NOW: beginner (can't run 30 min, < 6 months, little volume, or a restart that
 * is still small), experienced (> 2 years, 40+ km, 4+ sessions). Someone who ran for years but
 * restarts at 10 km a week is a beginner today; a restart already back at 20+ km is not.
 */
export function levelOf(i: Intake): Level {
  if (i.continuous < 30 || i.experience === 'never' || i.experience === 'lt6m' || i.weeklyKm < 15 || (i.experience === 'restart' && i.weeklyKm < 20)) return 'beginner';
  if (i.experience === 'gt2y' && i.weeklyKm >= 40 && i.sessions >= 4) return 'experienced';
  return 'recreational';
}

export interface Analysis {
  level: Level; levelLabel: string; careful: boolean; reasons: string[]; parqYes: boolean;
  vdot: number; vdotEstimated: boolean; maxHr: number; maxHrEstimated: boolean; recovery: number;
  goal: Goal; track: Track; health: Health; fitness: Fitness;
}

/** Everything the plan needs, derived from the answers. */
export function analyzeIntake(i: Intake, today: string): Analysis {
  const level = levelOf(i);
  const bmi = bmiOf(i);
  const risks: string[] = [];
  if (bmi && bmi > 30) risks.push('BMI boven 30');
  if ((i.age ?? 0) >= 45 && level === 'beginner') risks.push('beginnen na 45 jaar');
  if (i.injuries.some((x) => !i.injuryNow.includes(x))) risks.push('blessure het voorbije jaar');
  if (i.sleep === 'lt6') risks.push('weinig slaap');
  if (i.stress === 'high') risks.push('veel stress');
  const parqYes = i.parq.some(Boolean);
  const recovery = Math.max(0.85, 1 - (i.sleep === 'lt6' ? 0.07 : 0) - (i.stress === 'high' ? 0.05 : 0) - (i.physicalJob ? 0.03 : 0));
  const health: Health = { age: i.age, level, complaints: i.injuryNow, medical: parqYes, continuousMin: i.continuous, risks, recovery };

  const raceMin = i.raceKm && i.raceTime ? parseTime(i.raceTime, i.raceKm) : undefined;
  const other = Math.min(3, i.otherHours * 0.5);
  const estimate = i.continuous < 30 ? 28 + other : Math.max(30, Math.min(46, 30 + i.weeklyKm * 0.2 + other));
  // Order of trust: an entered race result, then what the imported runs show, then an estimate.
  const vdot = raceMin && i.raceKm ? vdotFromRace(i.raceKm * 1000, raceMin) : i.data?.vdot ?? estimate;
  // Tanaka (2001): 208 − 0.7 × age is a better estimate than 220 − age. A higher value seen
  // in the imported runs is a real measurement, so it wins over the estimate.
  const tanaka = i.age ? Math.round(208 - 0.7 * i.age) : 190;
  const maxHr = i.maxHr && i.maxHr >= 120 && i.maxHr <= 230 ? i.maxHr : Math.max(tanaka, i.data?.maxHrSeen ?? 0);
  const preset = GOAL_PRESETS.find((p) => p.kind === i.goalKind);
  const distanceKm = i.goalKind === 'custom' || i.goalKind === 'trail' ? i.distanceKm : preset?.km ?? i.distanceKm;
  const fitness: Fitness = {
    weeklyKm: i.continuous < 30 ? 0 : i.weeklyKm, longestRunKm: i.continuous < 30 ? 0 : i.longestKm, vdot, maxHr: i.hrWatch ? maxHr : undefined,
    careful: isCareful(health), level: trainLevel(health), continuousMin: health.continuousMin, recovery,
  };
  const base: Goal = {
    raceDate: i.date ?? today, distanceKm, kind: i.goalKind, name: i.goalName?.trim() || preset?.label || `${distanceKm} km`,
    targetTimeMin: i.ambition === 'time' && i.targetTime ? parseTime(i.targetTime, distanceKm) : undefined,
    ambition: i.ambition, elevationM: i.goalKind === 'trail' ? i.elevationM ?? 0 : undefined, sideRaces: [],
  };
  const weeksAvail = i.dateMode === 'date' && i.date ? Math.max(1, Math.ceil((Date.parse(i.date) - Date.parse(today)) / (7 * 86400000))) : 0;
  const track = planTrack(base, fitness, i.runDays, weeksAvail);
  const goal = { ...base, raceDate: i.dateMode === 'date' && i.date ? i.date : recommendedDate(today, track.recommendedWeeks) };
  const reasons = [...(level === 'beginner' ? ['beginnersniveau'] : []), ...(i.injuryNow.length ? ['huidige klachten'] : []), ...((i.age ?? 0) >= 55 ? ['leeftijd 55+'] : []), ...(parqYes ? ['gezondheidsvragen (PAR-Q)'] : []), ...risks];
  return {
    level, levelLabel: { starter: 'Starter', novice: 'Beginner', intermediate: 'Recreatief', advanced: 'Ervaren' }[track.level],
    careful: fitness.careful!, reasons, parqYes, vdot, vdotEstimated: !raceMin && !i.data?.vdot, maxHr, maxHrEstimated: !i.maxHr && !(i.data?.maxHrSeen && i.data.maxHrSeen >= tanaka), recovery, goal, track, health, fitness,
  };
}

/** The profile fields to store after the intake (the plan restarts today). */
export function intakeToProfile(i: Intake, today: string) {
  const a = analyzeIntake(i, today);
  const avail: Availability = {
    runDays: i.weekdays.length ? i.weekdays : [0, 1, 2, 3, 4, 5, 6], unavailable: [], maxRunDays: i.runDays,
    strengthPerWeek: i.strengthPerWeek, strengthFocus: i.focus.length ? i.focus : focusFor(i.injuryNow),
  };
  return {
    goal: a.goal, avail, maxHr: a.maxHr, weeklyKm: a.fitness.weeklyKm, longestRunKm: a.fitness.longestRunKm, vdot: a.vdot,
    health: a.health, intake: i, hrWatch: i.hrWatch, goalHistory: [], moves: {}, feedback: [], logs: {}, planStart: today, onboarded: true,
  };
}

/** Step validation: the first problem in the answers of a quiz step, or '' when fine. */
export function stepProblem(step: string, i: Intake, today: string): string {
  if (step === 'you') return !i.age || i.age < 10 || i.age > 99 ? 'Vul je leeftijd in.' : (i.heightCm && (i.heightCm < 120 || i.heightCm > 230)) ? 'Lengte lijkt niet te kloppen (cm).' : (i.weightKg && (i.weightKg < 30 || i.weightKg > 250)) ? 'Gewicht lijkt niet te kloppen (kg).' : '';
  if (step === 'running') {
    if (i.continuous < 30) return '';
    if (i.weeklyKm <= 0 || i.weeklyKm > 250) return 'Hoeveel kilometer loop je nu gemiddeld per week?';
    if (i.longestKm <= 0 || i.longestKm > 120) return 'Wat was je langste loop de voorbije 4 weken (km)?';
    if (i.raceTime && (!i.raceKm || !parseTime(i.raceTime, i.raceKm))) return 'Kies de afstand en een tijd zoals 25:30 of 1:45:00.';
    return '';
  }
  if (step === 'goal') {
    if ((i.goalKind === 'custom' || i.goalKind === 'trail') && (!(i.distanceKm >= 1) || i.distanceKm > 120)) return 'Kies een afstand tussen 1 en 120 km.';
    if (i.dateMode === 'date' && (!i.date || i.date <= today)) return 'Kies een datum in de toekomst, of laat de app kiezen.';
    if (i.ambition === 'time' && (!i.targetTime || !parseTime(i.targetTime, i.distanceKm))) return 'Vul een streeftijd in, bv. 55:00 of 1:59:00.';
    return '';
  }
  if (step === 'plan') return i.weekdays.length < i.runDays ? `Kies minstens ${i.runDays} weekdagen.` : i.strengthPerWeek > 0 && i.focus.length === 0 ? 'Kies minstens één krachtfocus of zet kracht op Geen.' : '';
  if (step === 'recovery') return i.maxHr && (i.maxHr < 120 || i.maxHr > 230) ? 'Max. hartslag lijkt onwaarschijnlijk (120-230).' : '';
  return '';
}

/** Pre-fill the running answers from imported runs (the person can still change them). */
export function intakeFromData(i: Intake, a: Assessment): Intake {
  const continuous = a.continuousMin >= 30 ? 45 : a.continuousMin >= 15 ? 20 : a.continuousMin >= 5 ? 10 : a.continuousMin > 0 ? 2 : 0;
  // The export often covers only a few months, so it can raise the experience but not lower it.
  // "Never" is clearly wrong for someone with runs: guess from the level the runs show.
  const rank = ['never', 'lt6m', '6to24m', 'gt2y'];
  const fromData: Intake['experience'] = a.historyWeeks >= 104 ? 'gt2y' : a.historyWeeks >= 26 || a.level !== 'beginner' ? '6to24m' : 'lt6m';
  const experience: Intake['experience'] = i.experience === 'restart' ? 'restart' : rank.indexOf(fromData) > rank.indexOf(i.experience) ? fromData : i.experience;
  return {
    ...i, data: a, continuous, experience: a.daysSinceLast > 28 && experience !== 'never' ? 'restart' : experience,
    sessions: Math.max(1, Math.min(6, Math.round(a.perWeek))), weeklyKm: a.weeklyKm, longestKm: a.longestKm,
  };
}
