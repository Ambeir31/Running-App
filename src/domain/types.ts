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
}

export interface SideRace {
  date: string;
  name: string;
  km: number;
  priority: 'B' | 'C';
}

export interface Goal {
  raceDate: string; // ISO yyyy-mm-dd
  distanceKm: number;
  name?: string;
  targetTimeMin?: number;
  sideRaces?: SideRace[];
}

export interface Fitness {
  weeklyKm: number; // recent average
  longestRunKm: number;
  vdot?: number;
  maxHr?: number;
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
