import { useCallback, useEffect, useRef, useState } from 'react';
import { todayIso } from '../lib/dates';
import { usePlan } from '../state/PlanContext';
import { loadConfig } from './config';
import { stravaApi, stravaError } from './strava';
import { syncStrava } from './sync';

/** Sync Strava now (button) or automatically when the app opens and the last sync is 3+ hours old. */
export function useStravaSync(auto = false) {
  const { strava, activities, sessionsByDate, logs, update, logRun, ready } = usePlan();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const tried = useRef(false);

  const run = useCallback(async () => {
    if (!strava) return;
    const cfg = await loadConfig();
    const api = stravaApi(cfg);
    if (!api) { setMsg('De Strava-koppeling is nog niet ingesteld (zie Instellen onderaan).'); return; }
    setBusy(true); setMsg('');
    try {
      const r = await syncStrava(api, strava, activities, Object.values(sessionsByDate).flat(), logs, todayIso());
      update({ strava: r.strava, activities: r.activities });
      r.newLogs.forEach(logRun);
      const extra = r.newLogs.filter((l) => l.key.includes('#')).length; const ticked = r.newLogs.length - extra;
      setMsg(r.found ? `${r.found} ${r.found === 1 ? 'loop' : 'loopjes'} opgehaald${ticked ? `, ${ticked} ${ticked === 1 ? 'training' : 'trainingen'} afgevinkt` : ''}${extra ? `, ${extra} extra ${extra === 1 ? 'training' : 'trainingen'} gelogd` : ''}.` : 'Geen nieuwe loopjes.');
    } catch (e) {
      setMsg(stravaError(e));
      if (e instanceof Error && e.message === 'relink') update({ strava: undefined });
    } finally { setBusy(false); }
  }, [strava, activities, sessionsByDate, logs, update, logRun]);

  useEffect(() => {
    if (!auto || !ready || !strava || tried.current) return;
    if (strava.lastSync && Date.now() - strava.lastSync < 3 * 3600_000) return;
    const t = setTimeout(() => { tried.current = true; run(); }, 0); // after the render, not inside it
    return () => clearTimeout(t);
  }, [auto, ready, strava, run]);

  return { run, busy, msg };
}

/** Invisible: keeps Strava up to date while the app is used. */
export function AutoSync() { useStravaSync(true); return null; }
