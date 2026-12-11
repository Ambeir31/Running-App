import { Linking, Platform } from 'react-native';
import { mergeSource } from '../domain/agenda';
import { addDays } from '../lib/calendar';
import { todayIso } from '../lib/dates';
import { usePlan } from '../state/PlanContext';
import { callbackUrl, loadConfig, randomId } from './config';
import { fetchGoogleEvents, googleToken } from './google';
import { outlookLoginUrl } from './outlook';
import { loginUrl, stravaApi, STRAVA_STATE } from './strava';

/** Where the app goes after a sign-in that leaves the app (Strava, Microsoft). */
export const LINK_RETURN = 'running-app/link-return';
const go = (url: string) => { if (Platform.OS === 'web') window.location.assign(url); else Linking.openURL(url); };

/** The actions behind "Koppel": shared by the Koppelingen screen and the step-by-step helper. */
export function useLinks() {
  const { agenda, update, goal } = usePlan();
  const today = todayIso();
  const to = goal.raceDate > addDays(today, 120) ? goal.raceDate : addDays(today, 120);

  /** Leaves the app; `back` is where to land after the Strava screen. */
  const strava = async (back?: string): Promise<string | undefined> => {
    const api = stravaApi(await loadConfig());
    if (!api) return 'Vul eerst je Strava-sleutels in.';
    const state = randomId(24);
    localStorage.setItem(STRAVA_STATE, state);
    if (back) localStorage.setItem(LINK_RETURN, back); else localStorage.removeItem(LINK_RETURN);
    go(loginUrl(api, state, callbackUrl()));
  };
  const outlook = async (back?: string): Promise<string | undefined> => {
    const cfg = await loadConfig();
    if (!cfg.msClientId) return 'Vul eerst je Microsoft-sleutel in.';
    if (back) localStorage.setItem(LINK_RETURN, back); else localStorage.removeItem(LINK_RETURN);
    go(await outlookLoginUrl(cfg.msClientId));
  };
  /** Opens a Google popup (must start from a tap); returns a message for the person. */
  const google = async (again = false): Promise<{ ok: boolean; msg: string }> => {
    const cfg = await loadConfig();
    if (!cfg.googleClientId) return { ok: false, msg: 'Vul eerst je Google-sleutel in.' };
    try {
      const token = await googleToken(cfg.googleClientId, again);
      const r = await fetchGoogleEvents(token, addDays(today, -7), to);
      update({ agenda: mergeSource(agenda, 'google', r.events, today) });
      return { ok: true, msg: `Google Agenda: ${r.events.length} afspraken uit ${r.calendars} ${r.calendars === 1 ? 'agenda' : 'agenda’s'}.` };
    } catch (e) {
      const m = e instanceof Error ? e.message : '';
      return {
        ok: false,
        msg: m === 'closed' ? 'Het Google-venster werd gesloten. Probeer opnieuw.'
          : m === 'access_denied' || m === 'denied' ? 'Je gaf geen toegang tot je agenda. Vink “agenda bekijken” aan en probeer opnieuw.'
          : m === 'gis' ? 'Kon Google niet laden. Controleer je verbinding of contentblocker.'
          : m === 'popup_failed_to_open' ? 'Je browser blokkeerde het Google-venster. Sta pop-ups toe en probeer opnieuw.'
          : 'Google Agenda ophalen lukte niet. Controleer of je jezelf als testgebruiker toevoegde, en probeer opnieuw.',
      };
    }
  };
  const unlink = (src: 'google' | 'outlook' | 'iphone') => {
    if (!agenda) return;
    const next = mergeSource(agenda, src, [], today);
    const linked = { ...(next.linked ?? {}) }; delete linked[src];
    update({ agenda: { ...next, linked } });
  };
  return { strava, outlook, google, unlink };
}
