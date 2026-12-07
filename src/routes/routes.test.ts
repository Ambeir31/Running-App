import { buildOrsBody, parseOrsResponse } from './ors';
import { planRoute } from './planRoute';
import { projectPoints, toGpx } from './gpx';
import { DEFAULT_PREFS, Fetcher } from './types';

const start = { lat: 51.0543, lon: 3.7174 }; // Gent
const feature = (km: number) => ({ features: [{ geometry: { coordinates: [[3.7174, 51.0543], [3.72, 51.06], [3.7174, 51.0543]] }, properties: { summary: { distance: km * 1000 }, ascent: 20, descent: 20 } }] });

test('loop request has round_trip, avoids highways and prefers quiet/green', () => {
  const b: any = buildOrsBody({ start, distanceKm: 10, prefs: DEFAULT_PREFS }, 10000);
  expect(b.coordinates).toEqual([[3.7174, 51.0543]]);
  expect(b.options.round_trip.length).toBe(10000);
  expect(b.options.avoid_features).toContain('highways');
  expect(b.options.profile_params.weightings).toEqual({ green: 0.8, quiet: 0.8 });
});
test('point to point request has two coordinates and no round_trip', () => {
  const b: any = buildOrsBody({ start, end: { lat: 51.1, lon: 3.8 }, distanceKm: 10, prefs: { ...DEFAULT_PREFS, avoidBusy: false, preferGreen: false } }, 0);
  expect(b.coordinates).toHaveLength(2);
  expect(b.options.round_trip).toBeUndefined();
  expect(b.options.profile_params).toBeUndefined();
});
test('response parsing gives km and lat/lon', () => {
  const r = parseOrsResponse(feature(9.5));
  expect(r.distanceKm).toBeCloseTo(9.5);
  expect(r.points[1]).toEqual({ lat: 51.06, lon: 3.72 });
});
test('loop length is corrected until within tolerance', async () => {
  const calls: number[] = [];
  const fetcher: Fetcher = async (_u, init) => {
    const len = JSON.parse(init.body!).options.round_trip.length as number;
    calls.push(len);
    return { ok: true, status: 200, json: async () => feature((len * 0.7) / 1000) }; // always 30% too short
  };
  const r = await planRoute(fetcher, 'key', { start, distanceKm: 10, prefs: DEFAULT_PREFS });
  expect(calls.length).toBeGreaterThan(1);
  expect(calls[1]).toBeGreaterThan(calls[0]);
  expect(r.onTarget).toBe(true);
  expect(Math.abs(r.distanceKm - 10)).toBeLessThan(0.8);
});
test('invalid key gives a readable error', async () => {
  const fetcher: Fetcher = async () => ({ ok: false, status: 403, json: async () => ({}) });
  await expect(planRoute(fetcher, 'bad', { start, distanceKm: 5, prefs: DEFAULT_PREFS })).rejects.toThrow('API-sleutel');
});
test('gpx contains track points', () => {
  const g = toGpx('Test & "route"', [start, { lat: 51.06, lon: 3.72 }]);
  expect(g).toContain('<trkpt lat="51.054300" lon="3.717400"/>');
  expect(g).toContain('Test &amp; &quot;route&quot;');
});
test('projection stays inside the box', () => {
  projectPoints([start, { lat: 51.07, lon: 3.74 }], 300, 200).forEach(([x, y]) => { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(300); expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(200); });
});
