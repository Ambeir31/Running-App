export interface HrZones {
  z1: [number, number]; // recovery
  z2: [number, number]; // easy / aerobic base
  z3: [number, number]; // steady / marathon
  z4: [number, number]; // threshold
  z5: [number, number]; // VO2max / intervals
  easyCeiling: number;
}

/** Zones as % of max HR. Easy running = zone 2, ceiling 75% of max. */
export function hrZones(maxHr: number): HrZones {
  const r = (a: number, b: number): [number, number] => [Math.round(maxHr * a), Math.round(maxHr * b)];
  return {
    z1: r(0.5, 0.6),
    z2: r(0.6, 0.75),
    z3: r(0.75, 0.83),
    z4: r(0.83, 0.9),
    z5: r(0.9, 1),
    easyCeiling: Math.round(maxHr * 0.75),
  };
}

/**
 * If easy runs average above the zone-2 ceiling, the planned easy pace is too fast:
 * return a slow-down factor (1 = fine).
 */
export function easyPaceAdjustment(avgHrOfEasyRuns: number, maxHr: number): number {
  const ceiling = hrZones(maxHr).easyCeiling;
  if (avgHrOfEasyRuns <= ceiling) return 1;
  return Math.min(1.12, 1 + (avgHrOfEasyRuns - ceiling) * 0.01);
}
