import { fetchOrs, NetworkError } from './ors';
import { fetchOsrm } from './osrm';
import { Fetcher, RouteRequest, RouteResult } from './types';

const TOLERANCE = 0.07; // loops within 7% of the requested distance count as on target

/**
 * Loop routes come back only approximately as long as requested, so we retry with a corrected
 * length (max 4 tries) and keep the closest. A point-to-point route is returned as is.
 */
/** openrouteservice when we have a key and can reach it; otherwise the keyless OSRM foot profile. */
function makeFetchRoute(fetcher: Fetcher, apiKey: string) {
  let useOrs = !!apiKey;
  return async (req: RouteRequest, lengthM: number) => {
    if (useOrs) {
      try { return await fetchOrs(fetcher, apiKey, req, lengthM); }
      catch (e) { if (!(e instanceof NetworkError) && !String((e as Error).message).includes('API-sleutel')) throw e; useOrs = false; }
    }
    return fetchOsrm(fetcher, req, lengthM);
  };
}

export async function planRoute(fetcher: Fetcher, apiKey: string, req: RouteRequest): Promise<RouteResult> {
  const fetchRoute = makeFetchRoute(fetcher, apiKey);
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
