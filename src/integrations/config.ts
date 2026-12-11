import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Settings for the direct connections. Mostly public identifiers: the Google and
 * Microsoft client IDs and the address of the Strava bridge. Normally they are baked in at build
 * time from GitHub repository variables; they can also be filled in on the device (Koppelingen ›
 * Instellen), which wins.
 */
export interface IntegrationConfig {
  googleClientId: string; msClientId: string;
  /** Strava through the bridge: only set when the bridge has the Strava keys. */
  stravaWorker: string;
  /** Address of the bridge (Cloudflare Worker); it also reads calendar links that a browser may not. */
  bridge: string;
  /** Own Strava app, direct mode without the bridge. Only ever stored on this device, never built in. */
  stravaClientId?: string; stravaSecret?: string;
  /** Own Claude API key for the one-tap coach check. Only on this device. */
  claudeKey?: string;
}
const KEY = 'running-app/integrations';

export const BUILT_IN: IntegrationConfig = {
  googleClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ?? '',
  msClientId: process.env.EXPO_PUBLIC_MS_CLIENT_ID ?? '',
  stravaWorker: process.env.EXPO_PUBLIC_STRAVA_WORKER ?? '',
  bridge: process.env.EXPO_PUBLIC_BRIDGE || process.env.EXPO_PUBLIC_STRAVA_WORKER || '',
};

export async function loadConfig(): Promise<IntegrationConfig> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const own = raw ? (JSON.parse(raw) as Partial<IntegrationConfig>) : {};
    return {
      googleClientId: own.googleClientId?.trim() || BUILT_IN.googleClientId,
      msClientId: own.msClientId?.trim() || BUILT_IN.msClientId,
      stravaWorker: (own.stravaWorker?.trim() || BUILT_IN.stravaWorker).replace(/\/$/, ''),
      bridge: (own.stravaWorker?.trim() || BUILT_IN.bridge).replace(/\/$/, ''),
      stravaClientId: own.stravaClientId?.trim() || undefined, stravaSecret: own.stravaSecret?.trim() || undefined,
      claudeKey: own.claudeKey?.trim() || undefined,
    };
  } catch { return BUILT_IN; }
}
export const saveConfig = (c: Partial<IntegrationConfig>) => AsyncStorage.setItem(KEY, JSON.stringify(c));
/** Change some values and keep the rest. */
export async function patchConfig(c: Partial<IntegrationConfig>) { await saveConfig({ ...(await ownConfig()), ...c }); }
export async function ownConfig(): Promise<Partial<IntegrationConfig>> {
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

/** Address of the bridge for screens (empty while loading or when there is none). */
export function useBridge(): string {
  const [b, setB] = useState(BUILT_IN.bridge);
  useEffect(() => { loadConfig().then((c) => setB(c.bridge)); }, []);
  return b;
}
