import { fetchOrs } from './ors';
import { Fetcher, RouteRequest, RouteResult } from './types';

const TOLERANCE = 0.07; // loops within 7% of the requested distance count as on target

/**
 * Loop routes come back only approximately as long as requested, so we retry with a corrected
 * length (max 4 tries) and keep the closest. A point-to-point route is returned as is.
 */
export async function planRoute(fetcher: Fetcher, apiKey: string, req: RouteRequest): Promise<RouteResult> {
  if (req.end) {
    const r = await fetchOrs(fetcher, apiKey, req, 0);
    return { ...r, onTarget: Math.abs(r.distanceKm - req.distanceKm) / req.distanceKm <= TOLERANCE };
  }
  const targetM = req.distanceKm * 1000;
  let lengthM = targetM;
  let best: RouteResult | undefined;
  for (let i = 0; i < 4; i++) {
    const r = await fetchOrs(fetcher, apiKey, req, lengthM);
    const err = Math.abs(r.distanceKm * 1000 - targetM) / targetM;
    const candidate: RouteResult = { ...r, onTarget: err <= TOLERANCE };
    if (!best || err < Math.abs(best.distanceKm * 1000 - targetM) / targetM) best = candidate;
    if (candidate.onTarget) break;
    lengthM = Math.max(500, lengthM * (targetM / (r.distanceKm * 1000 || targetM)));
  }
  return best!;
}
