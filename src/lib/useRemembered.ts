import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

const PREFIX = 'running-app/view/';
const web = Platform.OS === 'web' && typeof localStorage !== 'undefined';

/** Read a remembered choice (web: synchronous, so the first frame already shows it). */
export function readRemembered<T>(key: string, fallback: T, valid: (v: unknown) => boolean = () => true): T {
  if (!web) return fallback;
  try { const raw = localStorage.getItem(PREFIX + key); if (raw == null) return fallback; const v = JSON.parse(raw); return valid(v) ? (v as T) : fallback; } catch { return fallback; }
}

/**
 * useState that remembers the person's choice of view (calendar month/week/day, map style, open sections…)
 * on this device, so the screen opens the way they left it instead of on the default.
 */
export function useRemembered<T>(key: string, fallback: T, valid?: (v: unknown) => boolean) {
  const [value, setValue] = useState<T>(() => readRemembered(key, fallback, valid));
  const [loaded, setLoaded] = useState(web);
  useEffect(() => { // native: read asynchronously once
    if (web) return;
    AsyncStorage.getItem(PREFIX + key).then((raw) => {
      if (raw != null) { const v = JSON.parse(raw); if (!valid || valid(v)) setValue(v); }
    }).catch(() => undefined).finally(() => setLoaded(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    if (!loaded) return;
    const raw = JSON.stringify(value);
    if (web) { try { localStorage.setItem(PREFIX + key, raw); } catch { /* private mode */ } } else AsyncStorage.setItem(PREFIX + key, raw).catch(() => undefined);
  }, [key, value, loaded]);
  return [value, setValue] as const;
}
