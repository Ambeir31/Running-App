/** Daniels/Gilbert VDOT model: race result -> fitness -> predicted times and training paces. */

const vo2 = (v: number) => -4.6 + 0.182258 * v + 0.000104 * v * v; // v in m/min
const pctMax = (t: number) => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t); // t in min

export function vdotFromRace(distanceM: number, timeMin: number): number {
  return vo2(distanceM / timeMin) / pctMax(timeMin);
}

export function predictTimeMin(vdot: number, distanceM: number): number {
  let lo = 1, hi = 1000;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    vdotFromRace(distanceM, mid) > vdot ? (lo = mid) : (hi = mid);
  }
  return (lo + hi) / 2;
}

/** Speed (m/min) at a fraction of VO2max. */
function speedAt(vdot: number, fraction: number): number {
  const target = vdot * fraction;
  let lo = 50, hi = 600;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    vo2(mid) < target ? (lo = mid) : (hi = mid);
  }
  return (lo + hi) / 2;
}

const paceMinKm = (mPerMin: number) => 1000 / mPerMin;

export interface Paces { easy: number; marathon: number; tempo: number; interval: number } // min/km

export function trainingPaces(vdot: number): Paces {
  return {
    easy: paceMinKm(speedAt(vdot, 0.65)),
    marathon: paceMinKm(speedAt(vdot, 0.8)),
    tempo: paceMinKm(speedAt(vdot, 0.88)),
    interval: paceMinKm(speedAt(vdot, 0.98)),
  };
}

export const fmtPace = (m: number) => `${Math.floor(m)}:${String(Math.round((m % 1) * 60)).padStart(2, '0')}`;
export const fmtTime = (min: number) => {
  const s = Math.round(min * 60);
  return `${Math.floor(s / 3600)}u${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
};

/**
 * Prediction from a short race is optimistic when weekly mileage / long runs are low.
 * The penalty grows with the goal distance (a 5 km hardly cares, a marathon does).
 */
export function realisticTimeMin(vdot: number, distanceKm: number, weeklyKm: number, longestKm: number): number {
  const raw = predictTimeMin(vdot, distanceKm * 1000);
  const needWeekly = Math.min(60, Math.max(25, distanceKm * 1.5));
  const needLong = Math.min(32, Math.max(10, distanceKm * 0.75));
  const mileage = Math.min(1, weeklyKm / needWeekly);
  const longRun = Math.min(1, longestKm / needLong);
  const weight = distanceKm >= 40 ? 0.08 : distanceKm >= 20 ? 0.05 : distanceKm >= 9 ? 0.03 : 0.015;
  return raw * (1 + weight * (1 - (mileage * 0.6 + longRun * 0.4)));
}

export const realisticMarathonMin = (vdot: number, weeklyKm: number, longestKm: number) =>
  realisticTimeMin(vdot, 42.195, weeklyKm, longestKm);

export type Feasibility = 'safe' | 'realistic' | 'ambitious' | 'unrealistic';
/** Compare a target time with the realistic prediction. */
export function feasibility(targetMin: number, realisticMin: number): Feasibility {
  const faster = (realisticMin - targetMin) / realisticMin; // >0 = target faster than prediction
  if (faster <= -0.05) return 'safe';
  if (faster <= 0.015) return 'realistic';
  if (faster <= 0.06) return 'ambitious';
  return 'unrealistic';
}

export const fmtHMS = (min: number) => {
  const s = Math.round(min * 60);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
};

/** Parse "3:45", "3:45:00", "3u45", "45:30" (mm:ss when below 3 parts and first < 10 means h:mm for long goals). */
export function parseTime(text: string, distanceKm: number): number | undefined {
  const parts = text.trim().replace(/[uh]/gi, ':').split(':').map((x) => x.trim()).filter((x) => x !== '');
  if (parts.length === 0 || parts.some((x) => !/^\d+$/.test(x))) return undefined;
  const n = parts.map(Number);
  if (n.length === 3) return n[0] * 60 + n[1] + n[2] / 60;
  if (n.length === 2) return distanceKm >= 15 ? n[0] * 60 + n[1] : n[0] + n[1] / 60; // h:mm for long goals, mm:ss for short
  return distanceKm >= 15 ? n[0] * 60 : n[0];
}

export const fmtGoalTime = (min: number, distanceKm: number) => (distanceKm >= 15 ? fmtTime(min) : fmtHMS(min));
