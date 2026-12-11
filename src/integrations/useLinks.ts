import { Linking, Platform } from 'react-native';
import { callbackUrl, loadConfig, randomId } from './config';
import { loginUrl, stravaApi, STRAVA_STATE } from './strava';

/** Where the app goes after a sign-in that leaves the app (Strava). */
export const LINK_RETURN = 'running-app/link-return';
const go = (url: string) => { if (Platform.OS === 'web') window.location.assign(url); else Linking.openURL(url); };

/** The actions behind "Koppel": shared by the Koppelingen screen and the step-by-step helper. */
export function useLinks() {
  /** Leaves the app; `back` is where to land after the Strava screen. */
  const strava = async (back?: string): Promise<string | undefined> => {
    const api = stravaApi(await loadConfig());
    if (!api) return 'Vul eerst je Strava-sleutels in.';
    const state = randomId(24);
    localStorage.setItem(STRAVA_STATE, state);
    if (back) localStorage.setItem(LINK_RETURN, back); else localStorage.removeItem(LINK_RETURN);
    go(loginUrl(api, state, callbackUrl()));
  };
  return { strava };
}
