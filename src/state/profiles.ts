import { Activity, Assessment } from '../domain/activities';
import type { GarminLink, Wellness } from '../integrations/garmin';
import type { StravaLink } from '../integrations/strava';
import type { IntervalsLink } from '../integrations/intervals';
import type { AccountLink } from '../integrations/account';
import type { PlanEdits } from '../domain/adjust';
import type { CoachResult } from './coach';
import { vdotFromRace } from '../domain/fitness';
import { Health, defaultHealth, isCareful, trainLevel } from '../domain/health';
import { Intake } from '../domain/intake';
import { Availability, Fitness, Goal, RunLog } from '../domain/types';

export interface Feedback { date: string; rpe: number; fatigue: number; pain: string[]; note: string }
export interface Stored {
  goal: Goal; avail: Availability; maxHr: number; weeklyKm: number; longestRunKm: number; vdot: number;
  moves: Record<string, string>; feedback: Feedback[]; planStart: string; logs: Record<string, RunLog>; goalHistory: Goal[];
  /** false until the person has entered their own data in the welcome screen. */
  onboarded: boolean;
  /** Level, age and complaints: they shape how careful the plan is. */
  health: Health;
  /** Answers of the intake quiz (absent for profiles made before it existed). */
  intake?: Intake;
  /** false: no heart-rate watch, the plan steers on feel (RPE) instead of bpm. */
  hrWatch?: boolean;
  /** Runs imported from Garmin exports (CSV, GPX, FIT), last 12 months. */
  activities?: Activity[];
  /** Garmin Connect through the bridge (official program). */
  garmin?: GarminLink;
  /** Recovery per day from the watch (resting HR, HRV, sleep, stress). */
  wellness?: Record<string, Wellness>;
  /** Strava connection (synced with the account, so every device can fetch; never in an export). */
  strava?: StravaLink;
  /** intervals.icu (free; Garmin sends everything there): personal API key, synced with the account, never in an export. */
  intervals?: IntervalsLink;
  /** Runs whose automatic log you deleted: never logged again. */
  ignoredRuns?: string[];
  /** Changes from the coach check, applied on top of the generated plan. */
  edits?: PlanEdits;
  /** The last coach check (verdict, what changed, how to undo it). */
  coach?: CoachResult;
  /** Look of the app for this profile: light/dark (or follow the phone) and accent colour. */
  appearance?: { mode: 'auto' | 'light' | 'dark'; accent: string; /** Colour pattern (storm, desert, polar); replaces mode + accent. */ scheme?: string };
}
export interface ProfileMeta { id: string; name: string; /** Account this profile syncs with (login stays on this device). */ account?: AccountLink }
/** What an account stores online: the profile's name and data. */
export interface SyncPayload { name: string; stored: Stored }
export interface ProfileList { active: string; list: ProfileMeta[] }

export const MAIN_ID = 'main';
export const PROFILES_KEY = 'running-app/profiles';
/** The first profile keeps the original key so existing data is never touched. */
export const profileKey = (id: string) => (id === MAIN_ID ? 'running-app/v1' : `running-app/profile/${id}`);

const addDays = (iso: string, n: number) => {
  const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Neutral starting point for a new person: no personal data, a 10 km goal 16 weeks ahead. */
export function neutralData(today: string): Stored {
  return {
    goal: { raceDate: addDays(today, 16 * 7), distanceKm: 10, kind: '10k', name: '10 km' },
    avail: { runDays: [0, 1, 2, 3, 4, 5, 6], unavailable: [], maxRunDays: 4, strengthPerWeek: 2 },
    maxHr: 190, weeklyKm: 20, longestRunKm: 8, vdot: vdotFromRace(5000, 27),
    moves: {}, feedback: [], planStart: today, logs: {}, goalHistory: [], onboarded: false, health: defaultHealth(),
  };
}

/** Merge stored data over neutral defaults. Data saved before profiles existed counts as onboarded. */
export function normalize(raw: unknown, today: string): Stored {
  const base = neutralData(today);
  if (!raw || typeof raw !== 'object') return base;
  // `agenda` came from older versions (agenda link, removed): dropped so it no longer takes space.
  const { agenda: _old, ...r } = raw as Partial<Stored> & { agenda?: unknown };
  return { ...base, ...r, onboarded: r.onboarded ?? true, health: { ...base.health, ...(r.health ?? {}) } };
}

/** Parse an exported profile; returns undefined when it is not a usable profile. */
export function parseImport(text: string, today: string): Stored | undefined {
  try {
    const j = JSON.parse(text.trim());
    if (!j || typeof j !== 'object' || !j.goal || typeof j.goal.raceDate !== 'string' || !(j.goal.distanceKm > 0)) return undefined;
    return normalize({ ...j, onboarded: true }, today);
  } catch { return undefined; }
}

export const newId = () => Math.random().toString(36).slice(2, 8);

/** What the planner needs from a stored profile. */
export function fitnessOf(s: Stored): Fitness {
  return {
    weeklyKm: s.weeklyKm, longestRunKm: s.longestRunKm, vdot: s.vdot, maxHr: s.hrWatch === false ? undefined : s.maxHr,
    careful: isCareful(s.health), level: trainLevel(s.health), continuousMin: s.health.continuousMin, recovery: s.health.recovery,
  };
}

/** Keep a year of imported runs, newest data wins for the same day and distance. */
export function mergeActivities(old: Activity[] | undefined, add: Activity[], today: string): Activity[] {
  const from = new Date(Date.parse(today) - 365 * 86400000).toISOString().slice(0, 10);
  const map = new Map<string, Activity>();
  for (const a of [...(old ?? []), ...add]) if (a.date >= from) map.set(`${a.date}|${a.sport ?? 'run'}|${Math.round(a.km * 2) / 2}${a.sport ? `|${a.id ?? a.minutes}` : ''}`, a);
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Restart the plan from today at the level the data shows: volume, long run, fitness score,
 * max heart rate (only ever raised: the data shows a floor) and the level used for the content.
 */
export function applyAssessment(s: Stored, a: Assessment, today: string): Partial<Stored> {
  return {
    weeklyKm: a.weeklyKm, longestRunKm: a.longestKm,
    ...(a.vdot ? { vdot: a.vdot } : {}),
    ...(a.maxHrSeen && a.maxHrSeen > s.maxHr ? { maxHr: a.maxHrSeen } : {}),
    health: { ...s.health, level: a.level, continuousMin: a.continuousMin },
    planStart: today, moves: {},
  };
}

/** A profile as JSON for moving to another device: without login tokens. */
export const exportable = (s: Stored) => JSON.stringify({ ...s, strava: undefined, garmin: undefined, intervals: undefined });

/**
 * Two devices changed the profile at the same time: the newer online copy wins for settings, but no
 * training is lost: logs, feedback, runs and recovery days of both are kept.
 */
export function mergeStored(local: Stored, remote: Stored, today: string): Stored {
  const g = remote.garmin && local.garmin && remote.garmin.key === local.garmin.key
    ? { ...remote.garmin, lastSync: Math.max(remote.garmin.lastSync ?? 0, local.garmin.lastSync ?? 0) || undefined }
    : remote.garmin ?? local.garmin;
  return {
    ...remote,
    logs: { ...local.logs, ...remote.logs },
    feedback: [...remote.feedback, ...local.feedback.filter((f) => !remote.feedback.some((r) => r.date === f.date))].sort((a, b) => a.date.localeCompare(b.date)),
    activities: local.activities || remote.activities ? mergeActivities(local.activities, remote.activities ?? [], today) : undefined,
    wellness: local.wellness || remote.wellness ? { ...local.wellness, ...remote.wellness } : undefined,
    ignoredRuns: local.ignoredRuns || remote.ignoredRuns ? [...new Set([...(local.ignoredRuns ?? []), ...(remote.ignoredRuns ?? [])])].slice(-200) : undefined,
    ...(g ? { garmin: g } : {}),
    ...(remote.strava || local.strava ? { strava: freshestStrava(local.strava, remote.strava) } : {}),
    ...(remote.intervals || local.intervals ? { intervals: remote.intervals ?? local.intervals } : {}),
  };
}

/** Strava refresh tokens change at every refresh: the copy with the latest expiry is the valid one. */
function freshestStrava(a?: StravaLink, b?: StravaLink): StravaLink | undefined {
  if (!a || !b) return b ?? a;
  const n = (a.expires_at ?? 0) >= (b.expires_at ?? 0) ? a : b;
  return { ...n, lastSync: Math.max(a.lastSync ?? 0, b.lastSync ?? 0) || undefined };
}
