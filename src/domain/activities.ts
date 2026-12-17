import { extraKey } from '../lib/extraRuns';
import { vdotFromRace } from './fitness';
import { Level } from './health';

/**
 * Real runs (from a Garmin export or the in-app log) → the level someone is at right now.
 * Everything here is pure so it can be tested without files or a phone.
 */
export interface Activity {
  date: string; // YYYY-MM-DD
  km: number;
  minutes: number;
  avgHr?: number;
  maxHr?: number;
  trail?: boolean;
  source: 'csv' | 'gpx' | 'fit' | 'log' | 'garmin' | /** older data, Strava was removed */ 'strava';
  /** Not a run (Garmin type, e.g. CYCLING): kept to show, never counted as running. */
  sport?: string;
  /** Id at the source (Garmin), so a synced run is logged only once. */
  id?: string;
}

export interface Assessment {
  /** Runs found in the last 8 weeks (the window the level is based on). */
  runs: number;
  /** Average km per week over the last 4 weeks. */
  weeklyKm: number;
  /** Average runs per week over the last 4 weeks. */
  perWeek: number;
  /** Longest run in the last 6 weeks (km) and the longest duration (min). */
  longestKm: number;
  longestMin: number;
  /** Fitness score estimated from pace and heart rate, and how it was found. */
  vdot?: number;
  vdotBasis?: 'race' | 'hr' | 'best';
  /** Highest heart rate seen in the data (a floor for the real maximum). */
  maxHrSeen?: number;
  /** Days since the most recent run. */
  daysSinceLast: number;
  /** Weeks of history in the data (for experience). */
  historyWeeks: number;
  level: Level;
  /** Minutes of non-stop running the data shows (capped at 45 like the intake). */
  continuousMin: number;
  first?: string; last?: string;
}

const DAY = 86400000;
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

/** Oxygen cost of running at a speed (m/min), Daniels/Gilbert. */
const vo2 = (v: number) => -4.6 + 0.182258 * v + 0.000104 * v * v;

/**
 * VDOT from an ordinary (not all-out) run using heart rate. Two common conversions are
 * averaged: Swain et al. (1994) %HRmax = 0.64 × %VO2max + 37, and %HRreserve ≈ %VO2reserve
 * (ACSM; resting HR assumed 60 when unknown). Only for steady runs of 20+ minutes between
 * 65 % and 95 % of max HR, where those relations hold reasonably well.
 */
export function vdotFromHr(km: number, minutes: number, avgHr: number, maxHr: number, restHr = 60): number | undefined {
  const pHr = avgHr / maxHr;
  if (minutes < 20 || km < 3 || pHr < 0.65 || pHr > 0.95) return undefined;
  const cost = vo2((km * 1000) / minutes);
  const swain = cost / ((pHr * 100 - 37) / 64);
  const hrr = (avgHr - restHr) / (maxHr - restHr);
  const reserve = (cost - 3.5) / hrr + 3.5;
  const v = (swain + reserve) / 2;
  return v >= 20 && v <= 85 ? v : undefined;
}

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const r1 = (x: number) => Math.round(x * 10) / 10;

/** Keep one run per date+distance (the same run from two files or the log). */
export function dedupe(acts: Activity[]): Activity[] {
  const out = new Map<string, Activity>();
  for (const a of acts) {
    const k = `${a.date}|${Math.round(a.km * 2) / 2}`;
    const prev = out.get(k);
    // Prefer an entry with heart rate.
    if (!prev || (!prev.avgHr && a.avgHr)) out.set(k, a);
  }
  return [...out.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * The level the data shows, as of `today`.
 * `maxHr`: the known or estimated maximum (used for heart-rate based VDOT).
 */
export function assess(all: Activity[], today: string, maxHr?: number): Assessment | undefined {
  const acts = dedupe(all.filter((a) => !a.sport && a.km > 0.3 && a.minutes > 2 && a.date <= today));
  if (!acts.length) return undefined;
  const ago = (a: Activity) => days(a.date, today);
  const last4 = acts.filter((a) => ago(a) < 28);
  const last6 = acts.filter((a) => ago(a) < 42);
  const last8 = acts.filter((a) => ago(a) < 56);
  const weeklyKm = r1(last4.reduce((t, a) => t + a.km, 0) / 4);
  const perWeek = r1(last4.length / 4);
  const longest = last6.reduce<Activity | undefined>((b, a) => (!b || a.km > b.km ? a : b), undefined);
  const longestMin = last6.reduce((m, a) => Math.max(m, a.minutes), 0);
  const maxHrSeen = acts.reduce<number | undefined>((m, a) => (a.maxHr && a.maxHr >= 120 && a.maxHr <= 230 ? Math.max(m ?? 0, a.maxHr) : m), undefined);
  const hrMax = Math.max(maxHr ?? 0, maxHrSeen ?? 0) || undefined;

  // Heart-rate based estimate: median of the runs it applies to (robust against one odd run).
  const flat = last8.filter((a) => !a.trail);
  const byHr = hrMax ? flat.map((a) => (a.avgHr ? vdotFromHr(a.km, a.minutes, a.avgHr, hrMax) : undefined)).filter((v): v is number => v !== undefined) : [];
  // Without heart rate: the best effort of 3+ km is a floor (easy runs underestimate), so take
  // the best one and do not add anything to it.
  const best = flat.filter((a) => a.km >= 3).map((a) => vdotFromRace(a.km * 1000, a.minutes));
  // A hard effort (race, test: 90 %+ of max HR over 3+ km) says the most: use the best one.
  const hard = hrMax ? flat.filter((a) => a.km >= 3 && a.avgHr && a.avgHr >= 0.9 * hrMax).map((a) => vdotFromRace(a.km * 1000, a.minutes)) : [];
  const vdot = hard.length ? Math.max(...hard) : byHr.length >= 2 ? median(byHr) : best.length ? Math.max(...best) : undefined;
  const vdotBasis = hard.length ? 'race' as const : byHr.length >= 2 ? 'hr' as const : best.length ? 'best' as const : undefined;

  const historyWeeks = Math.floor(days(acts[0].date, today) / 7);
  const daysSinceLast = ago(acts[acts.length - 1]);
  const continuousMin = Math.min(45, Math.round(longestMin));
  const level: Level =
    continuousMin < 30 || weeklyKm < 15 || daysSinceLast > 28 ? 'beginner'
      : weeklyKm >= 40 && perWeek >= 4 && historyWeeks >= 26 ? 'experienced'
        : 'recreational';
  return {
    runs: last8.length, weeklyKm, perWeek, longestKm: r1(longest?.km ?? 0), longestMin: Math.round(longestMin),
    vdot: vdot ? Math.max(25, Math.min(80, r1(vdot))) : undefined, vdotBasis, maxHrSeen, daysSinceLast, historyWeeks, level, continuousMin,
    first: acts[0].date, last: acts[acts.length - 1].date,
  };
}

/** The in-app log as activities (logged runs count for the level too). */
/** Logs as runs for the level, except logs that came from a synced/imported run (that run is already counted). */
export const logsToActivities = (logs: Record<string, { date: string; km: number; minutes: number; avgHr?: number; src?: string }>): Activity[] =>
  Object.values(logs).filter((l) => !l.src).map((l) => ({ date: l.date, km: l.km, minutes: l.minutes, avgHr: l.avgHr, source: 'log' as const }));

/**
 * What the plan expected someone to be doing in the last 4 weeks: the planned km of those days
 * (days before the plan started count at the starting volume) and the longest planned run.
 * Following the plan raises the volume; that is progress, not a different level.
 */
export function expectedNow(
  sessions: { date: string; km: number; type: string }[], planStart: string, start: { weeklyKm: number; longestRunKm: number }, today: string,
): { weeklyKm: number; longestRunKm: number } {
  const from = new Date(Date.parse(today) - 28 * DAY).toISOString().slice(0, 10);
  const from6 = new Date(Date.parse(today) - 42 * DAY).toISOString().slice(0, 10);
  const inPlan = sessions.filter((x) => x.date >= from && x.date < today && x.type !== 'strength' && x.type !== 'rest');
  const before = Math.max(0, Math.min(28, days(from, planStart)));
  const km = inPlan.reduce((t, x) => t + x.km, 0) + (start.weeklyKm * before) / 7;
  const long = sessions.filter((x) => x.date >= from6 && x.date < today && x.type !== 'strength').reduce((m, x) => Math.max(m, x.km), 0);
  return { weeklyKm: r1(km / 4), longestRunKm: r1(Math.max(long, before > 0 ? start.longestRunKm : 0)) };
}

/** How far the plan is from what the data shows (for the "update your level" hint). Needs 4+ runs. */
export function levelDrift(a: Assessment, plan: { weeklyKm: number; longestRunKm: number; vdot: number }): string[] {
  const out: string[] = [];
  if (a.runs < 4 && a.daysSinceLast <= 28) return out;
  const rel = (x: number, y: number) => Math.abs(x - y) / Math.max(1, y);
  if (rel(a.weeklyKm, plan.weeklyKm) > 0.2 && Math.abs(a.weeklyKm - plan.weeklyKm) >= 4) out.push(`je loopt nu ${a.weeklyKm} km per week, het schema verwacht nu ${plan.weeklyKm}`);
  if (rel(a.longestKm, plan.longestRunKm) > 0.2 && Math.abs(a.longestKm - plan.longestRunKm) >= 2) out.push(`je langste loop is ${a.longestKm} km, het schema verwacht ${plan.longestRunKm}`);
  if (a.vdot && Math.abs(a.vdot - plan.vdot) >= 2) out.push(`je conditiescore lijkt ${a.vdot.toFixed(1)}, het schema rekent met ${plan.vdot.toFixed(1)}`);
  return out;
}

type AutoLog = { key: string; date: string; km: number; minutes: number; avgHr?: number; src: string };
const sameRun = (a: Activity, l: { date?: string; km?: number }) =>
  l.date === a.date && typeof l.km === 'number' && Math.abs(l.km - a.km) <= Math.max(0.2, a.km * 0.05);
/** Stable id of a run: the source id (Garmin), otherwise day + distance (files). */
export const runId = (a: Activity) => a.id ?? `${a.date}|${a.km}`;

/**
 * Runs (Garmin Connect or imported Garmin files) → logs, so the plan and progress fill themselves:
 * 1. a run on a day with a planned training (not logged yet) marks that training as done;
 * 2. any other run since the start of the plan (e.g. on a rest day) becomes an extra training.
 * A run is never logged twice: logs remember the run (`src`), a run that matches an existing log of
 * that day is treated as already logged, and runs whose log you deleted (`ignored`) stay away.
 */
export function autoLogs(
  all: Activity[], placed: { date: string; origDate: string; type: string }[], logs: Record<string, unknown>, today?: string, ignored: string[] = [],
): AutoLog[] {
  const out: AutoLog[] = [];
  // The same run from two sources (Garmin Connect and a file) counts once.
  const acts = all.filter((a, i) => a.source !== 'log' && !a.sport && !ignored.includes(runId(a)) && !all.slice(0, i).some((b) => b.source !== 'log' && sameRun(b, a)));
  // Every existing log already stands for one run of its day: by id, by distance, or else any run that day.
  const used = new Set<Activity>();
  const covered = new Set<string>();
  const take = (pick: (a: Activity) => boolean) => { const a = acts.find((x) => !used.has(x) && pick(x)); if (a) used.add(a); return a; };
  Object.entries(logs as Record<string, { date?: string; km?: number; src?: string }>).forEach(([key, l]) => {
    if (!l?.date || key.endsWith('|strength')) return;
    if (take((a) => runId(a) === l.src) || take((a) => sameRun(a, l)) || take((a) => a.date === l.date)) covered.add(key);
  });
  for (const p of placed) {
    if (p.type === 'strength' || p.type === 'rest') continue;
    const key = `${p.origDate}|${p.type}`;
    if (logs[key]) { if (!covered.has(key)) take((x) => x.date === p.date); continue; }
    const a = take((x) => x.date === p.date);
    if (!a) continue;
    out.push({ key, date: a.date, km: a.km, minutes: Math.round(a.minutes), avgHr: a.avgHr, src: runId(a) });
  }
  // Runs outside the plan: only from the plan's first day on, never history from before the goal.
  const start = placed.reduce((m, p) => (p.date < m ? p.date : m), '9999');
  acts.filter((a) => !used.has(a) && a.date >= start && (!today || a.date <= today)).forEach((a) => {
    const type = a.km >= 15 || a.minutes >= 80 ? 'long' : 'easy';
    out.push({ key: extraKey(a.date, type, a.id ? `s${a.id}` : `f${a.date.replace(/-/g, '')}${Math.round(a.km * 100)}`), date: a.date, km: a.km, minutes: Math.round(a.minutes), avgHr: a.avgHr, src: runId(a) });
  });
  return out;
}
