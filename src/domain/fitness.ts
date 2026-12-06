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
 * Marathon prediction from a short race is optimistic when weekly mileage is low.
 * Apply a penalty based on weekly km and longest run.
 */
export function realisticMarathonMin(vdot: number, weeklyKm: number, longestKm: number): number {
  const raw = predictTimeMin(vdot, 42195);
  const mileage = Math.min(1, weeklyKm / 60);
  const longRun = Math.min(1, longestKm / 32);
  const penalty = 1 + 0.08 * (1 - (mileage * 0.6 + longRun * 0.4));
  return raw * penalty;
}
