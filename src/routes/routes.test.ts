import { buildOrsBody, cleanKey, keyProblem, parseOrsResponse, probeOrs, setPreferredBase, testKey } from './ors';
import { planRoute } from './planRoute';
import { projectPoints, toGpx } from './gpx';
import { DEFAULT_PREFS, Fetcher } from './types';
import { buildOverpassQuery, findTracks, haversineKm, parseOverpass, trackWorkout } from './track';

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
function enc(points: { lat: number; lon: number }[]) {
  let out = '', pl = 0, po = 0;
  const put = (v: number) => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 0x20) { out += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } out += String.fromCharCode(v + 63); };
  for (const p of points) { const la = Math.round(p.lat * 1e6), lo = Math.round(p.lon * 1e6); put(la - pl); put(lo - po); pl = la; po = lo; }
  return out;
}
const valhallaJson = (km: number) => ({ trip: { legs: [{ shape: enc([{ lat: 51.0543, lon: 3.7174 }, { lat: 51.06, lon: 3.72 }]) }], summary: { length: km } } });
const waypointsOf = (u: string) => JSON.parse(decodeURIComponent(u.split('json=')[1])).locations as { lat: number; lon: number }[];

test('loop length is corrected until within tolerance', async () => {
  const sizes: number[] = [];
  const fetcher: Fetcher = async (u) => {
    const w = waypointsOf(u);
    const len = haversineKm(w[0], w[1]) + haversineKm(w[1], w[2]) + haversineKm(w[2], w[3]);
    sizes.push(len);
    return { ok: true, status: 200, json: async () => valhallaJson(len * 1.3 * 0.7) }; // route always 30% too short
  };
  const r = await planRoute(fetcher, '', { start, distanceKm: 10, prefs: DEFAULT_PREFS });
  expect(sizes.length).toBeGreaterThan(1);
  expect(sizes[1]).toBeGreaterThan(sizes[0]);
  expect(r.source).toBe('valhalla');
  expect(r.onTarget).toBe(true);
});
test('valhalla body reflects preferences and polyline decodes', () => {
  const b: any = buildValhallaBody([start, { lat: 51.06, lon: 3.72 }], DEFAULT_PREFS);
  expect(b.costing).toBe('pedestrian');
  expect(b.costing_options.pedestrian.use_living_streets).toBe(1);
  expect(b.costing_options.pedestrian.use_tracks).toBeGreaterThan(0);
  const off: any = buildValhallaBody([start, start], { avoidHighways: true, avoidBusy: false, preferGreen: false, avoidFerries: false });
  expect(off.costing_options.pedestrian).toEqual({});
  const pts = decodePolyline6(enc([{ lat: 51.0543, lon: 3.7174 }, { lat: -12.3456, lon: 120.5 }]));
  expect(pts[0].lat).toBeCloseTo(51.0543, 6); expect(pts[1].lon).toBeCloseTo(120.5, 6); expect(pts[1].lat).toBeCloseTo(-12.3456, 6);
});
test('falls back to the basic route when valhalla fails or is unreachable', async () => {
  const osrmOk = { ok: true, status: 200, json: async () => ({ routes: [{ distance: 10000, geometry: { coordinates: [[3.7, 51.05], [3.71, 51.06]] } }] }) };
  const down: Fetcher = async (u) => { if (u.includes('valhalla')) throw new TypeError('Failed to fetch'); return osrmOk; };
  expect((await planRoute(down, '', { start, distanceKm: 10, prefs: DEFAULT_PREFS })).source).toBe('osrm');
  const calls: string[] = [];
  const err: Fetcher = async (u) => { calls.push(u); return u.includes('valhalla') ? { ok: false, status: 500, json: async () => ({}) } : osrmOk; };
  expect((await planRoute(err, '', { start, distanceKm: 10, prefs: DEFAULT_PREFS })).source).toBe('osrm');
  expect(calls.filter((c) => c.includes('valhalla')).length).toBe(1); // not retried after failing once
});
test('gpx contains track points', () => {
  const g = toGpx('Test & "route"', [start, { lat: 51.06, lon: 3.72 }]);
  expect(g).toContain('<trkpt lat="51.054300" lon="3.717400"/>');
  expect(g).toContain('Test &amp; &quot;route&quot;');
});
test('projection stays inside the box', () => {
  projectPoints([start, { lat: 51.07, lon: 3.74 }], 300, 200).forEach(([x, y]) => { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(300); expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(200); });
});



const overpass = { elements: [
  { type: 'way', center: { lat: 51.07, lon: 3.73 }, tags: { name: 'Piste Gent', leisure: 'track', sport: 'athletics' } },
  { type: 'way', center: { lat: 51.0701, lon: 3.7301 }, tags: { leisure: 'track', sport: 'athletics' } },
  { type: 'way', center: { lat: 51.2, lon: 3.9 }, tags: { operator: 'AC Test' } },
] };
test('overpass query targets athletics tracks', () => {
  const q = buildOverpassQuery(start, 15000);
  expect(q).toContain('leisure"="track"');
  expect(q).toContain('around:15000,51.0543,3.7174');
});
test('tracks are sorted, named and de-duplicated', () => {
  const t = parseOverpass(overpass, start);
  expect(t).toHaveLength(2);
  expect(t[0].name).toBe('Piste Gent');
  expect(t[1].name).toBe('AC Test');
  expect(t[0].distanceKm).toBeLessThan(t[1].distanceKm);
});
test('findTracks posts to overpass and throws on failure', async () => {
  let body = '';
  const ok: Fetcher = async (_u, init) => { body = init.body!; return { ok: true, status: 200, json: async () => overpass }; };
  expect((await findTracks(ok, start)).length).toBe(2);
  expect(body.startsWith('data=')).toBe(true);
  const bad: Fetcher = async () => ({ ok: false, status: 429, json: async () => ({}) });
  await expect(findTracks(bad, start)).rejects.toThrow('429');
});
test('track workouts', () => {
  const w = trackWorkout('interval', 10);
  expect(w.lines[1]).toMatch(/× \d+ m snel/);
  expect(trackWorkout('tempo', 10).lines[1]).toMatch(/ronden/);
});

test('key is cleaned and validated', () => {
  expect(cleanKey(' 5b3c e3597\n8511​ ')).toBe('5b3ce35978511');
  expect(keyProblem('abc')).toMatch(/te kort/);
  expect(keyProblem('5b3ce3597851110001cf6248aaaabbbbccccdddd')).toBeNull();
});
test('testKey explains network and auth failures', async () => {
  const net: Fetcher = async () => { throw new TypeError('Failed to fetch'); };
  expect(await testKey(net, 'a'.repeat(40))).toMatch(/Geen enkel adres bereikbaar[\s\S]*geblokkeerd/);
  const denied: Fetcher = async () => ({ ok: false, status: 403, json: async () => ({}) });
  expect(await testKey(denied, 'a'.repeat(40))).toMatch(/403/);
  const postBlocked: Fetcher = async (_u, init) => { if (init.method === 'POST') throw new TypeError('Failed to fetch'); return { ok: true, status: 200, json: async () => feature(0.3) }; };
  expect(await testKey(postBlocked, 'a'.repeat(40))).toMatch(/CORS/);
  const ok: Fetcher = async () => ({ ok: true, status: 200, json: async () => feature(0.3) });
  expect(await testKey(ok, 'a'.repeat(40))).toMatch(/^✓ Sleutel werkt/);
});

import { fetchOsrm, geocodeAny, loopWaypoints, osrmUrl } from './osrm';
import { buildValhallaBody, decodePolyline6 } from './valhalla';


test('loop waypoints form a closed triangle through the start, ~lengthM around', () => {
  const w = loopWaypoints(start, 10000, 1);
  expect(w[0]).toEqual(start); expect(w[3]).toEqual(start);
  const len = haversineKm(w[0], w[1]) + haversineKm(w[1], w[2]) + haversineKm(w[2], w[0]);
  expect(len * 1000).toBeGreaterThan(10000 / 1.3 * 0.75); expect(len * 1000).toBeLessThan(10000 / 1.3 * 1.05);
  expect(loopWaypoints(start, 10000, 2)[1]).not.toEqual(w[1]);
  expect(osrmUrl(w)).toContain('routed-foot');
});
const osrmJson = (km: number) => ({ routes: [{ distance: km * 1000, geometry: { coordinates: [[3.7, 51.05], [3.71, 51.06]] } }] });
test('works without a key via OSRM; error on failure', async () => {
  const f: Fetcher = async () => ({ ok: true, status: 200, json: async () => osrmJson(5) });
  expect((await fetchOsrm(f, { start, end: { lat: 51.1, lon: 3.8 }, distanceKm: 5, prefs: DEFAULT_PREFS }, 0)).points).toHaveLength(2);
  const bad: Fetcher = async () => ({ ok: false, status: 500, json: async () => ({}) });
  await expect(fetchOsrm(bad, { start, distanceKm: 5, prefs: DEFAULT_PREFS }, 5000)).rejects.toThrow('500');
});
test('geocodeAny falls back to Nominatim', async () => {
  const f: Fetcher = async (u) => { if (u.includes('heigit')) throw new TypeError('x'); return { ok: true, status: 200, json: async () => [{ lat: '51.0', lon: '3.7' }] }; };
  expect(await geocodeAny(f, 'k'.repeat(40), 'Gent')).toEqual({ lat: 51, lon: 3.7 });
  expect(await geocodeAny(f, '', 'Gent')).toEqual({ lat: 51, lon: 3.7 });
});

test('a stray extra character in a base64 key is repaired; garbage is flagged', () => {
  const good = Buffer.from('{"org":"abc123","id":"def456","h":"murmur64"}').toString('base64');
  expect(cleanKey(good)).toBe(good);
  const bad = good.replace(/=*$/, '') + 't=';
  expect(cleanKey(bad.slice(0, -2) + 't' + '=')).toBeTruthy();
  const withExtra = good.slice(0, -2) + 't' + good.slice(-2);
  expect(cleanKey(withExtra)).toBe(good);
  expect(keyProblem('eyJ' + 'x'.repeat(50))).toMatch(/beschadigd/);
  expect(keyProblem(good.padEnd(40, 'A')) ?? '').not.toMatch(/beschadigd/);
});

test('probe tries candidate addresses in order, skips 404/410 and remembers the working one', async () => {
  const seen: string[] = [];
  const f: Fetcher = async (u) => { seen.push(u); if (u.startsWith('https://api.heigit.org/openrouteservice/')) return { ok: false, status: 404, json: async () => ({}) }; if (u.startsWith('https://api.heigit.org/ors/')) return { ok: true, status: 200, json: async () => ({ features: [{ geometry: { coordinates: [3.7, 51.0] } }] }) }; return { ok: false, status: 410, json: async () => ({}) }; };
  const r = await probeOrs(f, 'a'.repeat(40));
  expect(r.worked).toBe(true);
  expect(r.lines[0]).toMatch(/404.*pad klopt niet/);
  expect(r.lines[1]).toMatch(/200 OK/);
  expect(r.lines.join('')).not.toContain('a'.repeat(40));
  setPreferredBase(null);
});

import { detourPoint, planVariants } from './planRoute';
test('variants of a loop use different seeds; of a point-to-point route different detours', async () => {
  const seen: string[] = [];
  const f: Fetcher = async (u) => { seen.push(u); const w = waypointsOf(u); return { ok: true, status: 200, json: async () => valhallaJson(w.length ? 10 : 0) }; };
  const loops = await planVariants(f, '', { start, distanceKm: 10, prefs: DEFAULT_PREFS });
  expect(loops).toHaveLength(3);
  const firsts = seen.map((u) => JSON.stringify(waypointsOf(u)[1]));
  expect(new Set(firsts).size).toBeGreaterThan(2);
  seen.length = 0;
  const end = { lat: 51.1, lon: 3.8 };
  const p2p = await planVariants(f, '', { start, end, distanceKm: 8, prefs: DEFAULT_PREFS }, 3, 0);
  expect(p2p).toHaveLength(3);
  const counts = seen.map((u) => waypointsOf(u).length).sort();
  expect(counts).toEqual([2, 3, 3]); // direct + two detours
  expect(detourPoint(start, end, 0.3)).not.toEqual(detourPoint(start, end, -0.3));
});
test('variants tolerate failures but throw when all fail', async () => {
  let n = 0;
  const half: Fetcher = async () => { n++; if (n % 2) throw new TypeError('x'); return { ok: true, status: 200, json: async () => ({ routes: [{ distance: 10000, geometry: { coordinates: [[3.7, 51.05], [3.71, 51.06]] } }] }) }; };
  expect((await planVariants(half, '', { start, distanceKm: 10, prefs: DEFAULT_PREFS })).length).toBeGreaterThan(0);
  const dead: Fetcher = async () => { throw new TypeError('x'); };
  await expect(planVariants(dead, '', { start, distanceKm: 10, prefs: DEFAULT_PREFS })).rejects.toBeTruthy();
});

describe('start point name (reverse geocoding)', () => {
  const { reverseNominatim } = require('./osrm');
  const res = (body: unknown, ok = true) => ({ ok, json: async () => body });
  it('gives street + number and place', async () => {
    const f = jest.fn().mockResolvedValue(res({ address: { road: 'Kouter', house_number: '7', city: 'Gent' } }));
    expect(await reverseNominatim(f, { lat: 51.05, lon: 3.72 })).toBe('Kouter 7, Gent');
    expect(f.mock.calls[0][0]).toContain('/reverse?');
  });
  it('is quiet when it fails', async () => {
    expect(await reverseNominatim(jest.fn().mockRejectedValue(new Error('x')), { lat: 0, lon: 0 })).toBeUndefined();
    expect(await reverseNominatim(jest.fn().mockResolvedValue(res({}, false)), { lat: 0, lon: 0 })).toBeUndefined();
  });
});
