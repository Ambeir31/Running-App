import { NetworkError } from './ors';
import { fetchOsrm } from './osrm';
import { fetchValhalla } from './valhalla';
import { Fetcher, RouteRequest, RouteResult } from './types';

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
