export type SessionType = 'easy' | 'long' | 'tempo' | 'interval' | 'strength' | 'race' | 'rest';

export interface Availability {
  /** Weekdays (0=Sun..6=Sat) the athlete can run. */
  runDays: number[];
  /** Date ranges (ISO yyyy-mm-dd) with no training at all, e.g. holidays. */
  unavailable: { from: string; to: string }[];
  /** Max running days per week (default 5): the planner picks the best spread. */
  maxRunDays?: number;
  /** Strength sessions per week (default 2, 2-3 recommended). */
  strengthPerWeek?: number;
  /** What the strength sessions focus on (default: legs, core, ankle). With strengthPerWeek 0 there are none. */
  strengthFocus?: import('./strength').StrengthFocus[];
}

export interface SideRace {
  date: string;
  name: string;
  km: number;
  priority: 'B' | 'C';
}

export type GoalKind = '5k' | '10k' | 'half' | 'marathon' | 'trail' | 'custom';

export const GOAL_PRESETS: { kind: GoalKind; label: string; km: number }[] = [
  { kind: '5k', label: '5 km', km: 5 },
  { kind: '10k', label: '10 km', km: 10 },
  { kind: 'half', label: 'Halve marathon', km: 21.0975 },
  { kind: 'marathon', label: 'Marathon', km: 42.195 },
  { kind: 'trail', label: 'Trail', km: 18 },
  { kind: 'custom', label: 'Eigen afstand', km: 15 },
];

export interface Goal {
  raceDate: string; // ISO yyyy-mm-dd
  distanceKm: number;
  kind?: GoalKind;
  name?: string;
  targetTimeMin?: number;
  sideRaces?: SideRace[];
}

export interface Fitness {
  weeklyKm: number; // recent average
  longestRunKm: number;
  vdot?: number;
  maxHr?: number;
  /** Careful plan (beginner, complaints, age 55+, medical): longer base, lower peak, no hard intervals. */
  careful?: boolean;
}

export interface Session {
  date: string;
  type: SessionType;
  km: number;
  note: string;
  /** Pace range in min/km as [fast, slow], indicative only. */
  paceRange?: [number, number];
  /** Heart rate ceiling (bpm) for easy/long runs: leads over pace. */
  hrCeiling?: number;
  /** Strength session exercises. */
  exercises?: string[];
}

export interface Week {
  start: string; // Monday ISO
  phase: 'base' | 'build' | 'peak' | 'taper';
  targetKm: number;
  sessions: Session[];
}

/** A completed run, keyed like a planned session: `${origDate}|${type}`. */
export interface RunLog {
  key: string;
  date: string; // day the run was actually done
  km: number;
  minutes: number;
  avgHr?: number;
}
