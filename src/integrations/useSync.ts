import { useCallback, useEffect, useRef, useState } from 'react';
import { mergeSource } from '../domain/agenda';
import { todayIso } from '../lib/dates';
import { cleanLink, readAgendaLinks } from '../lib/pickAgenda';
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
      setMsg(r.found ? `${r.found} ${r.found === 1 ? 'loop' : 'loopjes'} opgehaald${r.newLogs.length ? `, ${r.newLogs.length} ${r.newLogs.length === 1 ? 'training' : 'trainingen'} afgevinkt` : ''}.` : 'Geen nieuwe loopjes.');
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

/** Saved calendar links (e.g. iCloud) of this profile, also the single link of older versions. */
export const agendaLinks = (a?: { links?: string[]; url?: string; source?: string }) => a?.links ?? (a?.url && a.source === 'url' ? [a.url] : []);

/**
 * Calendar links: read again automatically when the app opens and the last read is 3+ hours old,
 * or now (button / a link just added). A failing link never empties the agenda.
 */
export function useAgendaLinks(auto = false) {
  const { agenda, update, goal, ready } = usePlan();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const tried = useRef(false);
  const links = agendaLinks(agenda);

  const run = useCallback(async (list: string[] = links, quiet = false): Promise<boolean> => {
    if (!list.length) return false;
    const cfg = await loadConfig();
    setBusy(true); if (!quiet) setMsg(null);
    try {
      const today = todayIso();
      const r = await readAgendaLinks(list, today, goal.raceDate, cfg.bridge);
      if (r.errors.length) { if (!quiet) setMsg({ ok: false, t: r.errors.join('\n') }); return false; }
      update({ agenda: { ...mergeSource(agenda, 'url', r.events, today), links: list.map(cleanLink), linksAt: Date.now() } });
      if (!quiet) setMsg({ ok: true, t: `${r.events.length} afspraken opgehaald uit ${list.length === 1 ? 'je agenda' : `${list.length} agenda’s`}.` });
      return true;
    } finally { setBusy(false); }
  }, [links, agenda, goal.raceDate, update]);

  useEffect(() => {
    if (!auto || !ready || !links.length || tried.current) return;
    if (agenda?.linksAt && Date.now() - agenda.linksAt < 3 * 3600_000) return;
    const t = setTimeout(() => { tried.current = true; run(links, true); }, 0);
    return () => clearTimeout(t);
  }, [auto, ready, links, agenda?.linksAt, run]);

  return { links, run, busy, msg };
}

/** Invisible: keeps Strava and calendar links up to date while the app is used. */
export function AutoSync() { useStravaSync(true); useAgendaLinks(true); return null; }
