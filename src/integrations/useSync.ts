import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { todayIso } from '../lib/dates';
import { usePlan } from '../state/PlanContext';
import { loadConfig } from './config';
import { fetchGarmin, fromGarmin } from './garmin';
import { stravaApi, stravaError } from './strava';
import { syncStrava } from './sync';
import { fetchIntervals, intervalsBase, intervalsError } from './intervals';
import { mergeActivities } from '../state/profiles';

const EVERY = 15 * 60_000;

/**
 * Sync Strava now (button) or automatically: when the app opens and each time it comes back to the
 * foreground, at most every 15 minutes. The new runs are logged by PlanContext (auto-logging).
 */
export function useStravaSync(auto = false) {
  const { strava, activities, sessionsByDate, logs, update, ready, ignoredRuns, account, syncNow } = usePlan();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const last = useRef(0);

  const run = useCallback(async () => {
    if (!strava) return;
    const cfg = await loadConfig();
    const api = stravaApi(cfg);
    if (!api) { setMsg('De Strava-koppeling is nog niet ingesteld (zie Instellen onderaan).'); return; }
    setBusy(true); setMsg('');
    try {
      last.current = Date.now();
      const r = await syncStrava(api, strava, activities, Object.values(sessionsByDate).flat(), logs, todayIso(), fetch, ignoredRuns);
      update({ strava: r.strava, activities: r.activities });
      const extra = r.newLogs.filter((l) => l.key.includes('#')).length; const ticked = r.newLogs.length - extra;
      setMsg(r.found ? `${r.found} ${r.found === 1 ? 'loop' : 'loopjes'} opgehaald${ticked ? `, ${ticked} ${ticked === 1 ? 'training' : 'trainingen'} afgevinkt` : ''}${extra ? `, ${extra} extra ${extra === 1 ? 'training' : 'trainingen'} gelogd` : ''}.` : 'Geen nieuwe loopjes.');
    } catch (e) {
      setMsg(stravaError(e));
      if (e instanceof Error && e.message === 'relink') {
        // With an account another device may hold the newer Strava tokens: fetch those first.
        if (account) syncNow(); else update({ strava: undefined });
      }
    } finally { setBusy(false); }
  }, [strava, activities, sessionsByDate, logs, update, ignoredRuns, account, syncNow]);

  const live = useRef(run);
  useEffect(() => { live.current = run; });
  const due = useCallback(() => !!strava && Date.now() - Math.max(last.current, strava.lastSync ?? 0) >= EVERY, [strava]);

  useEffect(() => {
    if (!auto || !ready || !due()) return;
    const t = setTimeout(() => live.current(), 0); // after the render, not inside it
    return () => clearTimeout(t);
  }, [auto, ready, due]);

  // Back in the app (a PWA stays open in the background): fetch the runs done in the meantime.
  useEffect(() => {
    if (!auto || !ready) return;
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active' && due()) live.current(); });
    const onVis = () => { if (typeof document !== 'undefined' && document.visibilityState === 'visible' && due()) live.current(); };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);
    return () => { sub.remove(); if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis); };
  }, [auto, ready, due]);

  return { run, busy, msg };
}

/** Invisible: keeps Strava, Garmin and intervals.icu up to date while the app is used. */
export function AutoSync() { useStravaSync(true); useGarminSync(true); useIntervalsSync(true); return null; }

/**
 * Garmin Connect: empty the bridge's mailbox (activities, sleep, HRV, resting HR) on opening, on coming
 * back to the app (at most every 15 minutes) and on the button. Runs are logged by PlanContext.
 */
export function useGarminSync(auto = false) {
  const { garmin, activities, wellness, update, ready } = usePlan();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const last = useRef(0);

  const run = useCallback(async () => {
    if (!garmin) return;
    const worker = (await loadConfig()).bridge;
    if (!worker) { setMsg('Het adres van de tussenserver ontbreekt (Instellen onderaan).'); return; }
    setBusy(true); setMsg(''); last.current = Date.now();
    try {
      const { items, now } = await fetchGarmin(worker, garmin.key, garmin.lastSync ?? 0);
      const g = fromGarmin(items);
      const days = { ...(wellness ?? {}) };
      for (const [d, w] of Object.entries(g.wellness)) days[d] = { ...days[d], ...w };
      update({ garmin: { ...garmin, lastSync: now }, activities: mergeActivities(activities, g.activities, todayIso()), wellness: days });
      const n = g.activities.length;
      setMsg(items.length ? `${n} ${n === 1 ? 'activiteit' : 'activiteiten'}${Object.keys(g.wellness).length ? ` en herstelgegevens van ${Object.keys(g.wellness).length} ${Object.keys(g.wellness).length === 1 ? 'dag' : 'dagen'}` : ''} opgehaald.` : 'Niets nieuws van Garmin.');
    } catch (e) {
      const relink = e instanceof Error && e.message === 'relink';
      setMsg(relink ? 'Garmin vraagt om opnieuw te koppelen.' : 'Kon de tussenserver niet bereiken. Controleer je verbinding.');
      if (relink) update({ garmin: undefined });
    } finally { setBusy(false); }
  }, [garmin, activities, wellness, update]);

  const live = useRef(run);
  useEffect(() => { live.current = run; });
  const due = useCallback(() => !!garmin && Date.now() - Math.max(last.current, garmin.lastSync ?? 0) >= EVERY, [garmin]);
  useEffect(() => {
    if (!auto || !ready || !due()) return;
    const t = setTimeout(() => live.current(), 0);
    return () => clearTimeout(t);
  }, [auto, ready, due]);
  useEffect(() => {
    if (!auto || !ready) return;
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active' && due()) live.current(); });
    const onVis = () => { if (typeof document !== 'undefined' && document.visibilityState === 'visible' && due()) live.current(); };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);
    return () => { sub.remove(); if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis); };
  }, [auto, ready, due]);

  return { run, busy, msg };
}

/**
 * intervals.icu: fetch activities and recovery since the last time (first time: 4 months, for the level) on
 * opening, on coming back to the app (at most every 15 minutes) and on the button. Runs are logged by PlanContext.
 */
export function useIntervalsSync(auto = false) {
  const { intervals, activities, wellness, update, ready } = usePlan();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const last = useRef(0);

  const run = useCallback(async () => {
    if (!intervals) return;
    setBusy(true); setMsg(''); last.current = Date.now();
    try {
      const today = todayIso();
      const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
      const oldest = intervals.lastSync ? day(intervals.lastSync - 3 * 86400000) : day(Date.now() - 120 * 86400000);
      const r = await fetchIntervals(intervalsBase((await loadConfig()).bridge), intervals.key, oldest, today);
      const days = { ...(wellness ?? {}) };
      for (const [d, w] of Object.entries(r.wellness)) days[d] = { ...days[d], ...w };
      update({ intervals: { ...intervals, lastSync: Date.now() }, activities: mergeActivities(activities, r.activities, today), wellness: days });
      const runs = r.activities.filter((a) => !a.sport).length;
      setMsg(r.activities.length ? `${runs} ${runs === 1 ? 'loop' : 'loopjes'}${r.activities.length > runs ? ` en ${r.activities.length - runs} andere ${r.activities.length - runs === 1 ? 'activiteit' : 'activiteiten'}` : ''} opgehaald.` : 'Niets nieuws op intervals.icu.');
    } catch (e) { setMsg(intervalsError(e)); } finally { setBusy(false); }
  }, [intervals, activities, wellness, update]);

  const live = useRef(run);
  useEffect(() => { live.current = run; });
  const due = useCallback(() => !!intervals && Date.now() - Math.max(last.current, intervals.lastSync ?? 0) >= EVERY, [intervals]);
  useEffect(() => {
    if (!auto || !ready || !due()) return;
    const t = setTimeout(() => live.current(), 0);
    return () => clearTimeout(t);
  }, [auto, ready, due]);
  useEffect(() => {
    if (!auto || !ready) return;
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active' && due()) live.current(); });
    const onVis = () => { if (typeof document !== 'undefined' && document.visibilityState === 'visible' && due()) live.current(); };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);
    return () => { sub.remove(); if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis); };
  }, [auto, ready, due]);

  return { run, busy, msg };
}
