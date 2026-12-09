import { NetworkError } from './ors';
import { fetchOsrm } from './osrm';
import { fetchValhalla } from './valhalla';
import { Fetcher, LatLon, RouteRequest, RouteResult } from './types';

const TOLERANCE = 0.07; // loops within 7% of the requested distance count as on target

/**
 * Loop routes come back only approximately as long as requested, so we retry with a corrected
 * length (max 4 tries) and keep the closest. A point-to-point route is returned as is.
 */
/**
 * Valhalla (with quiet/green preferences) first; when it is unreachable or fails, the plain OSRM foot profile.
 * openrouteservice is not used: its servers send no CORS headers, so a browser app cannot call it directly.
 */
function makeFetchRoute(fetcher: Fetcher) {
  let useValhalla = true;
  return async (req: RouteRequest, lengthM: number) => {
    if (useValhalla) {
      try { return await fetchValhalla(fetcher, req, lengthM); }
      catch (e) { if (!(e instanceof NetworkError) && !String((e as Error).message).includes('mislukt')) throw e; useValhalla = false; }
    }
    return fetchOsrm(fetcher, req, lengthM);
  };
}

export async function planRoute(fetcher: Fetcher, _apiKey: string, req: RouteRequest): Promise<RouteResult> {
  const fetchRoute = makeFetchRoute(fetcher);
  if (req.end) {
    const r = await fetchRoute(req, 0);
    return { ...r, onTarget: Math.abs(r.distanceKm - req.distanceKm) / req.distanceKm <= TOLERANCE };
  }
  const targetM = req.distanceKm * 1000;
  let lengthM = targetM;
  let best: RouteResult | undefined;
  for (let i = 0; i < 4; i++) {
    const r = await fetchRoute(req, lengthM);
    const err = Math.abs(r.distanceKm * 1000 - targetM) / targetM;
    const candidate: RouteResult = { ...r, onTarget: err <= TOLERANCE };
    if (!best || err < Math.abs(best.distanceKm * 1000 - targetM) / targetM) best = candidate;
    if (candidate.onTarget) break;
    lengthM = Math.max(500, lengthM * (targetM / (r.distanceKm * 1000 || targetM)));
  }
  return best!;
}

const OFFSETS = [0, 0.3, -0.3, 0.15, -0.15, 0.5, -0.5, 0.7, -0.7];

/** A point beside the middle of start-end, `factor` x the distance away (positive = left, negative = right). */
export function detourPoint(start: LatLon, end: LatLon, factor: number): LatLon {
  const k = Math.cos(((start.lat + end.lat) / 2) * (Math.PI / 180));
  const dx = (end.lon - start.lon) * k, dy = end.lat - start.lat;
  const len = Math.hypot(dx, dy) || 1e-9;
  const mx = (start.lon + end.lon) / 2, my = (start.lat + end.lat) / 2;
  return { lat: my + (dx / len) * len * factor, lon: mx + ((-dy / len) * len * factor) / k };
}

/**
 * Several different routes at once. Loops differ by direction (seed); point-to-point routes by a detour
 * to the left or right. `batch` 0 gives the first set, 1 the next, etc. Routes that fail are skipped.
 */
export async function planVariants(fetcher: Fetcher, apiKey: string, req: RouteRequest, count = 3, batch = 0): Promise<RouteResult[]> {
  const jobs = Array.from({ length: count }, (_, i) => {
    const k = batch * count + i;
    const r: RouteRequest = req.end
      ? { ...req, via: OFFSETS[k % OFFSETS.length] ? detourPoint(req.start, req.end, OFFSETS[k % OFFSETS.length]) : undefined }
      : { ...req, seed: k + 1 };
    return planRoute(fetcher, apiKey, r);
  });
  const settled = await Promise.allSettled(jobs);
  const ok = settled.flatMap((x) => (x.status === 'fulfilled' ? [x.value] : []));
  if (!ok.length) throw (settled.find((x) => x.status === 'rejected') as PromiseRejectedResult).reason;
  return ok;
}
