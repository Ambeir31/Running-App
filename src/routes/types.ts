export interface LatLon { lat: number; lon: number }

export interface RoutePrefs {
  /** Avoid motorways/highways (default on). */
  avoidHighways: boolean;
  /** Prefer quiet roads and paths: avoid traffic ("drukte vermijden"). */
  avoidBusy: boolean;
  /** Prefer green routes (parks, forest). */
  preferGreen: boolean;
  /** Avoid steps, ferries and tunnels where possible. */
  avoidFerries: boolean;
}

export const DEFAULT_PREFS: RoutePrefs = { avoidHighways: true, avoidBusy: true, preferGreen: true, avoidFerries: true };

export interface RouteRequest {
  start: LatLon;
  /** When set: point-to-point route. When omitted: a loop of `distanceKm`. */
  end?: LatLon;
  distanceKm: number;
  prefs: RoutePrefs;
  /** Variation: a different seed gives a different loop. */
  seed?: number;
  /** Optional detour point between start and end (used to make alternative A-to-B routes). */
  via?: LatLon;
}

export interface RouteResult {
  /** Route geometry as [lat, lon] pairs. */
  points: LatLon[];
  distanceKm: number;
  ascentM?: number;
  descentM?: number;
  /** True when the loop length is within tolerance of the requested distance. */
  onTarget: boolean;
  /** Which engine produced the route. */
  source?: 'ors' | 'osrm' | 'valhalla';
}

export type Fetcher = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;
