import { startToRunWeeks } from './startToRun';
import { Fitness, Goal, TrainLevel } from './types';

/**
 * Which track someone follows towards their goal, based on research comparing published plans:
 * - Start to Run (NHS Couch to 5K, Start2Run): run/walk until 30 min non-stop.
 * - Build-up to the distance: long run +1-2 km per week (Hal Higdon novice plans), taper per distance.
 * Novice plans (Higdon 10K/Half Novice) have no intervals; intermediate one quality session; advanced two.
 */
export interface Segment { kind: 'start' | 'build' | 'taper'; label: string; weeks: number; why: string }
export interface Track { segments: Segment[]; recommendedWeeks: number; warnings: string[]; level: TrainLevel; longGoal: number }

/** Long run the build-up aims for, by distance (incl. trail climb as effort-km) and level. */
export function longGoalFor(effortKm: number, level: TrainLevel, runDays: number): number {
  const novice = level === 'starter' || level === 'novice';
  if (effortKm <= 7) return novice ? 8 : level === 'advanced' ? 14 : 12;
  if (effortKm <= 12) return novice ? 12 : level === 'advanced' ? 18 : 16;
  if (effortKm <= 25) return novice ? 18 : level === 'advanced' ? 24 : 22;
  if (effortKm <= 45) return runDays <= 4 ? 26 : novice ? 30 : 32;
  return runDays <= 4 ? 28 : 34;
}

/** Effort distance: a trail with climb counts 1 km extra per 100 m D+. */
export const effortKm = (g: Goal) => g.distanceKm + (g.kind === 'trail' ? (g.elevationM ?? 0) / 100 : 0);

export const taperWeeksFor = (km: number) => (km <= 12 ? 1 : km <= 25 ? 2 : 3);

/** Weekly volume needed at the start of a distance build-up (prerequisites from Higdon/Active.com). */
const MIN_BASE = (km: number) => (km <= 7 ? 0 : km <= 12 ? 8 : km <= 25 ? 20 : 30);

const DAY = 86400000;

export function levelOf(f: Fitness): TrainLevel {
  if ((f.continuousMin ?? 60) < 30) return 'starter';
  return f.level ?? 'intermediate';
}

/**
 * Plan the track for this person and goal. `weeksAvailable` may be 0 for "no date": then the
 * recommended duration is used.
 */
export function planTrack(goal: Goal, f: Fitness, runDays: number, weeksAvailable: number): Track {
  const level = levelOf(f);
  const careful = !!f.careful || runDays <= 2;
  const str = goal.kind === 'start' || level === 'starter' ? startToRunWeeks(f.continuousMin ?? 60, careful).length : 0;
  const ek = effortKm(goal);
  const taper = goal.kind === 'start' ? 0 : taperWeeksFor(goal.distanceKm);
  const longGoal = longGoalFor(ek, level, runDays);
  const startLong = str > 0 ? 5 : Math.max(f.longestRunKm, 3);
  const step = careful ? 1 : level === 'advanced' ? 2 : 1.5;
  // Long run grows step km a week with a lighter week every 4th: (need / step) * 4/3 weeks.
  const growWeeks = Math.ceil((Math.max(0, longGoal * 0.95 - startLong) / step) * (4 / 3));
  const startBase = Math.max(str > 0 ? 13 : f.weeklyKm, 10);
  // Weekly volume must grow until it carries the long run (long run ≈ 36-60% of the week, see planner).
  const share = runDays >= 5 ? 0.36 : runDays <= 2 ? 0.6 : runDays === 3 ? 0.5 : 0.45;
  const growth = 1 + (careful ? 0.08 : 0.1) * Math.max(0.8, Math.min(1, f.recovery ?? 1));
  const needPeak = Math.max(MIN_BASE(ek), longGoal / share);
  const volWeeks = Math.max(0, Math.ceil(Math.log(Math.max(1, needPeak / startBase)) / Math.log(growth) / 0.7));
  const nov = level === 'starter' || level === 'novice';
  // Minimum distance phase incl. taper: 5 km 6 wk, 10 km 8, half 10 (novice 12, Higdon), marathon 12 (novice 16).
  const minBuild = (ek <= 7 ? 6 : ek <= 12 ? 8 : ek <= 25 ? (nov ? 12 : 10) : nov ? 16 : 12) - taper;
  const build = goal.kind === 'start' ? 0 : Math.max(minBuild, growWeeks + 1, volWeeks - taper + 2);
  const recommendedWeeks = str + build + taper;

  const total = weeksAvailable > 0 ? weeksAvailable : recommendedWeeks;
  const segments: Segment[] = [];
  const warnings: string[] = [];
  const strUse = goal.kind === 'start' ? Math.min(str, total) : Math.min(str, Math.max(0, total - 1));
  if (strUse > 0) segments.push({ kind: 'start', label: 'Start to Run', weeks: strUse, why: 'Afwisselend lopen en wandelen tot je 30 minuten aan één stuk loopt (NHS Couch to 5K, Start2Run).' });
  const rest = total - strUse;
  if (goal.kind !== 'start' && rest > 0) {
    const tw = Math.min(taper, Math.max(0, rest - 1));
    const bw = rest - tw;
    if (bw > 0) segments.push({ kind: 'build', label: `Opbouw naar ${goal.name ?? `${goal.distanceKm} km`}`, weeks: bw, why: buildWhy(ek, level, longGoal) });
    if (tw > 0) segments.push({ kind: 'taper', label: 'Afbouw', weeks: tw, why: 'Minder volume, intensiteit behouden: fris aan de start (Bosquet 2007).' });
  }
  if (weeksAvailable > 0 && weeksAvailable < recommendedWeeks) {
    const short = recommendedWeeks - weeksAvailable;
    if (strUse < str) warnings.push(`Je wedstrijd valt vóór het einde van Start to Run (${str} weken nodig). Loop hem met looppauzes, of kies een latere datum.`);
    else warnings.push(`Voor jouw startpunt raden schema's ongeveer ${recommendedWeeks} weken aan; je hebt er ${weeksAvailable} (${short} te weinig). De opbouw blijft veilig, maar het doel wordt ${ek > 21 ? 'uitlopen met loop-wandelpauzes (Galloway)' : 'eerder uitlopen dan een snelle tijd'}.`);
  }
  if (runDays <= 2 && ek > 25) warnings.push('Met 2 loopdagen per week haalt de lange loop niet de lengte die marathonschema\'s vragen. Kies 3 of meer dagen, of loop de marathon met loop-wandelpauzes.');
  if (f.weeklyKm < MIN_BASE(ek) && str === 0 && ek > 12) warnings.push(`Voor ${ek > 25 ? 'een marathon' : 'een halve marathon'} vragen de meeste schema's bij de start al ±${MIN_BASE(ek)} km per week. Het schema bouwt die basis eerst op.`);
  return { segments, recommendedWeeks, warnings, level, longGoal };
}

function buildWhy(ek: number, level: TrainLevel, longGoal: number): string {
  const content = level === 'starter' || level === 'novice'
    ? 'vooral rustig lopen, met versnellingen en speelse fartlek (geen zware intervallen, zoals in Higdon Novice)'
    : level === 'advanced' ? 'rustig volume met twee kwaliteitssessies per week bij 5+ loopdagen (tempo en intervallen, Daniels)'
      : 'rustig volume met één kwaliteitssessie per week (tempo of intervallen)';
  return `De lange loop groeit met 1 à 2 km per week tot ±${longGoal} km, ${content}; elke 4e week is lichter.`;
}

/** Recommended race date for a goal without a date: the Sunday after the recommended number of weeks. */
export function recommendedDate(today: string, weeks: number): string {
  const d = new Date(today + 'T00:00:00Z');
  const monday = d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY;
  return new Date(monday + (Math.max(1, weeks) * 7 - 1) * DAY).toISOString().slice(0, 10);
}
