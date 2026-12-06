export type SessionType = 'easy' | 'long' | 'tempo' | 'interval' | 'rest';

export interface Availability {
  /** Weekdays (0=Sun..6=Sat) the athlete can run. */
  runDays: number[];
  /** Date ranges (ISO yyyy-mm-dd) with no running, e.g. holidays. */
  unavailable: { from: string; to: string }[];
}

export interface Goal {
  raceDate: string; // ISO yyyy-mm-dd
  distanceKm: number;
  targetTimeMin?: number;
}

export interface Fitness {
  weeklyKm: number; // recent average
  longestRunKm: number;
}

export interface Session {
  date: string;
  type: SessionType;
  km: number;
  note: string;
}

export interface Week {
  start: string; // Monday ISO
  phase: 'base' | 'build' | 'peak' | 'taper';
  targetKm: number;
  sessions: Session[];
}
