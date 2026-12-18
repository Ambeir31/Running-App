import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Settings for the bridge (accounts, Strava and Garmin). The bridge address is baked in at build time; it can
 * also be filled in on the device (Koppelingen › Gevorderd), which wins.
 */
export interface IntegrationConfig {
  /** Address of the bridge (Cloudflare Worker): accounts and Garmin Connect. */
  bridge: string;
  /** Strava through the bridge: only set when the bridge has the Strava keys. */
  stravaWorker: string;
  /** Own Strava app, direct mode without the bridge. Only ever stored on this device, never built in. */
  stravaClientId?: string; stravaSecret?: string;
  /** Own Claude API key for the one-tap coach check. Only on this device. */
  claudeKey?: string;
}
type Own = Partial<IntegrationConfig>;
const KEY = 'running-app/integrations';

export const BUILT_IN: IntegrationConfig = {
  bridge: process.env.EXPO_PUBLIC_BRIDGE ?? process.env.EXPO_PUBLIC_STRAVA_WORKER ?? '',
  stravaWorker: process.env.EXPO_PUBLIC_STRAVA_WORKER ?? '',
};

export async function loadConfig(): Promise<IntegrationConfig> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const own = raw ? (JSON.parse(raw) as Own) : {};
    return {
      bridge: (own.bridge?.trim() || own.stravaWorker?.trim() || BUILT_IN.bridge).replace(/\/$/, ''),
      stravaWorker: (own.stravaWorker?.trim() || BUILT_IN.stravaWorker).replace(/\/$/, ''),
      stravaClientId: own.stravaClientId?.trim() || undefined, stravaSecret: own.stravaSecret?.trim() || undefined,
      claudeKey: own.claudeKey?.trim() || undefined,
    };
  } catch { return BUILT_IN; }
}
export const saveConfig = (c: Own) => AsyncStorage.setItem(KEY, JSON.stringify(c));
/** Change some values and keep the rest. */
export async function patchConfig(c: Own) { await saveConfig({ ...(await ownConfig()), ...c }); }
export async function ownConfig(): Promise<Own> {
  try { const raw = await AsyncStorage.getItem(KEY); return raw ? JSON.parse(raw) : {}; } catch { return {}; }
}

/** Where the app lives (with the GitHub Pages sub path), for OAuth redirects. */
export function appBase(): string {
  if (typeof window === 'undefined') return '';
  const env = (process.env.EXPO_PUBLIC_BASE_URL ?? '').replace(/\/$/, '');
  const guess = window.location.pathname.match(/^\/Running-App(?=\/|$)/i)?.[0] ?? '';
  return window.location.origin + (env || guess);
}
export const callbackUrl = () => `${appBase()}/koppeling`;

/** Random URL-safe string (state / PKCE verifier). */
export function randomId(n = 32): string {
  const a = new Uint8Array(n); crypto.getRandomValues(a);
  return Array.from(a, (b) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[b & 63]).join('');
}

/** The address the app was opened with (read once, before the router touches it): OAuth answers arrive here. */
export const INITIAL_URL = typeof window !== 'undefined' && window.location
  ? { path: window.location.pathname, hash: window.location.hash, search: window.location.search }
  : { path: '', hash: '', search: '' };
