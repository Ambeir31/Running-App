import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { assess, Assessment, autoLogs, expectedNow, levelDrift, logsToActivities } from '@/domain/activities';
import { applyEdits, CoachAnswer } from '@/domain/adjust';
import { buildPlan } from '@/domain/planner';
import { applyCoach, CoachResult, undoCoach } from './coach';
import { planTrack, Track } from '@/domain/programs';
import { Fitness, Goal, RunLog, Session, Week } from '@/domain/types';
import { todayIso } from '@/lib/dates';
import { exportable, Feedback, fitnessOf, MAIN_ID, neutralData, newId, normalize, parseImport, ProfileList, ProfileMeta, PROFILES_KEY, profileKey, Stored } from './profiles';

export type { Feedback };
export type Placed = Session & { origDate: string; manual?: boolean };

interface Ctx extends Stored {
  weeks: Week[]; sessionsByDate: Record<string, Placed[]>;
  /** What the planner uses (level, careful, max HR only with a watch...). */
  fitness: Fitness;
  /** The route to the goal: Start to Run, build-up, taper (+ warnings). */
  track: Track;
  /** The level the imported Garmin runs + logged runs show today (undefined without data). */
  current?: Assessment;
  /** Where the plan's starting point differs clearly from that level. */
  drift: string[];
  update: (patch: Partial<Stored>) => void;
  moveSession: (s: Placed, to: string) => void;
  /** Undo a manual move (the training goes back to its planned day). */
  resetMove: (s: Placed) => void;
  addFeedback: (f: Feedback) => void;
  logRun: (l: RunLog) => void;
  removeLog: (key: string) => void;
  /** Replace the goal and restart the plan from today (old goal goes to history when `archive`). */
  setGoal: (g: Goal, archive?: boolean) => void;
  ready: boolean;
  /** false at every app start until someone picks a profile (Netflix-style). */
  picked: boolean;
  pickProfile: (id: string) => void;
  openPicker: () => void;
  /** Profiles on this device: every profile has its own goal, data and plan. */
  profiles: ProfileMeta[]; activeId: string;
  switchProfile: (id: string) => void;
  newProfile: (name: string) => void;
  deleteProfile: (id: string) => void;
  renameProfile: (id: string, name: string) => void;
  exportProfile: () => string;
  /** Replace the active profile with exported data; false when the text is not a valid profile. */
  importProfile: (text: string) => boolean;
  /** Apply the changes of a coach check to the plan (returns what changed). */
  applyCoachAnswer: (a: CoachAnswer) => CoachResult;
  undoCoachAnswer: () => void;
}
const PlanContext = createContext<Ctx>(null as unknown as Ctx);
export const usePlan = () => useContext(PlanContext);

export function PlanProvider({ children }: { children: React.ReactNode }) {
  const [s, setS] = useState<Stored>(() => neutralData(todayIso()));
  const [meta, setMeta] = useState<ProfileList>({ active: MAIN_ID, list: [{ id: MAIN_ID, name: 'Mijn profiel' }] });
  const [ready, setReady] = useState(false);
  const [picked, setPicked] = useState(false);
  /** Which profile the data in `s` belongs to: saving only ever happens to that profile. */
  const loadedId = useRef<string | null>(null);

  // Load the profile list once, then whichever profile is active.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const rawMeta = await AsyncStorage.getItem(PROFILES_KEY).catch(() => null);
      let m: ProfileList = meta;
      if (rawMeta) { try { const p = JSON.parse(rawMeta) as ProfileList; if (p?.list?.length) m = p; } catch { /* keep default */ } }
      const raw = await AsyncStorage.getItem(profileKey(m.active)).catch(() => null);
      let data: unknown = null;
      if (raw) { try { data = JSON.parse(raw); } catch { data = null; } }
      if (cancelled) return;
      setMeta(m); setS(normalize(data, todayIso())); loadedId.current = m.active; if (m.list.length === 1) setPicked(true); setReady(true);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { if (ready && loadedId.current === meta.active) AsyncStorage.setItem(profileKey(meta.active), JSON.stringify(s)); }, [s, ready, meta.active]);
  useEffect(() => { if (ready) AsyncStorage.setItem(PROFILES_KEY, JSON.stringify(meta)); }, [meta, ready]);

  const fitness = useMemo(() => fitnessOf(s),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.weeklyKm, s.longestRunKm, s.vdot, s.maxHr, s.health, s.hrWatch]);
  const weeks = useMemo(() => applyEdits(buildPlan(s.goal, fitness, s.avail, s.planStart), s.edits).weeks, [s.planStart, s.goal, s.avail, fitness, s.edits]);
  const track = useMemo(() => planTrack(s.goal, fitness, s.avail.maxRunDays ?? 5, weeks.length), [s.goal, fitness, s.avail.maxRunDays, weeks.length]);

  const current = useMemo(() => assess([...(s.activities ?? []), ...logsToActivities(s.logs)], todayIso(), s.hrWatch === false ? undefined : s.maxHr), [s.activities, s.logs, s.maxHr, s.hrWatch]);
  const drift = useMemo(() => {
    if (!current) return [];
    const exp = expectedNow(weeks.flatMap((w) => w.sessions), s.planStart, s, todayIso());
    return levelDrift(current, { ...exp, vdot: s.vdot });
  }, [current, weeks, s]);

  const sessionsByDate = useMemo(() => {
    const m: Record<string, Placed[]> = {};
    weeks.flatMap((w) => w.sessions).forEach((x) => {
      const k = x.date + '|' + x.type;
      const date = s.moves[k] ?? x.date;
      (m[date] ??= []).push({ ...x, date, origDate: x.date, manual: !!s.moves[k] });
    });
    return m;
  }, [weeks, s.moves]);

  const update = useCallback((patch: Partial<Stored>) => setS((p) => ({ ...p, ...patch })), []);
  const moveSession = useCallback((sess: Placed, to: string) => {
    setS((p) => ({ ...p, moves: { ...p.moves, [`${sess.origDate}|${sess.type}`]: to } }));
  }, []);
  const resetMove = useCallback((sess: Placed) => setS((p) => { const moves = { ...p.moves }; delete moves[`${sess.origDate}|${sess.type}`]; return { ...p, moves }; }), []);
  const applyCoachAnswer = useCallback((a: CoachAnswer) => {
    const { next, result } = applyCoach(s, a, todayIso());
    setS(next);
    return result;
  }, [s]);
  const undoCoachAnswer = useCallback(() => setS((p) => undoCoach(p)), []);
  const addFeedback = useCallback((f: Feedback) => setS((p) => ({ ...p, feedback: [...p.feedback.filter((x) => x.date !== f.date), f] })), []);

  const logRun = useCallback((l: RunLog) => setS((p) => ({ ...p, logs: { ...p.logs, [l.key]: l } })), []);
  // Deleting a log that came from a synced/imported run also tells the auto-logging to leave that run alone.
  const removeLog = useCallback((key: string) => setS((p) => {
    const logs = { ...p.logs }; const src = logs[key]?.src; delete logs[key];
    const still = src && Object.values(logs).some((l) => l.src === src); // retyped: the run is still logged
    return { ...p, logs, ...(src && !still ? { ignoredRuns: [...(p.ignoredRuns ?? []), src].slice(-200) } : {}) };
  }), []);

  // Runs from Strava/Garmin (synced or imported) are logged by themselves: planned trainings ticked off, other runs as extras.
  useEffect(() => {
    if (!ready || !s.activities?.length) return;
    const today = todayIso();
    const add = autoLogs(s.activities, Object.values(sessionsByDate).flat().filter((x) => x.date <= today), s.logs, today, s.ignoredRuns)
      .filter((l) => !s.logs[l.key]);
    if (!add.length) return;
    const t = setTimeout(() => setS((p) => ({ ...p, logs: { ...p.logs, ...Object.fromEntries(add.filter((l) => !p.logs[l.key]).map((l) => [l.key, l])) } })), 0);
    return () => clearTimeout(t);
  }, [ready, s.activities, s.logs, s.ignoredRuns, sessionsByDate]);
  const setGoal = useCallback((g: Goal, archive = true) => setS((p) => ({
    ...p, goal: g, moves: {}, edits: undefined, planStart: todayIso(),
    goalHistory: archive ? [p.goal, ...p.goalHistory].slice(0, 10) : p.goalHistory,
  })), []);

  const loadProfile = useCallback(async (id: string, fresh?: Stored) => {
    setReady(false); loadedId.current = null;
    let data: unknown = fresh ?? null;
    if (!fresh) {
      const raw = await AsyncStorage.getItem(profileKey(id)).catch(() => null);
      if (raw) { try { data = JSON.parse(raw); } catch { data = null; } }
    }
    setS(normalize(data, todayIso())); loadedId.current = id; setReady(true);
  }, []);
  const pickProfile = useCallback((id: string) => { if (id !== meta.active) { setMeta((m) => ({ ...m, active: id })); loadProfile(id); } setPicked(true); }, [meta, loadProfile]);
  const openPicker = useCallback(() => setPicked(false), []);
  const switchProfile = useCallback((id: string) => {
    if (id === meta.active || !meta.list.some((p) => p.id === id)) return;
    setMeta((m) => ({ ...m, active: id })); loadProfile(id);
  }, [meta, loadProfile]);
  const newProfile = useCallback((name: string) => {
    const id = newId();
    setMeta((m) => ({ active: id, list: [...m.list, { id, name: name.trim() || 'Nieuw profiel' }] }));
    loadProfile(id, neutralData(todayIso())); setPicked(true);
  }, [loadProfile]);
  const deleteProfile = useCallback((id: string) => {
    AsyncStorage.removeItem(profileKey(id));
    const rest = meta.list.filter((p) => p.id !== id);
    if (rest.length === 0) {
      // Last profile: start over with an empty, un-onboarded one.
      const fresh = { id: MAIN_ID, name: 'Mijn profiel' };
      setMeta({ active: MAIN_ID, list: [fresh] }); loadProfile(MAIN_ID, neutralData(todayIso())); setPicked(false);
    } else if (id === meta.active) {
      setMeta({ active: rest[0].id, list: rest }); loadProfile(rest[0].id); setPicked(false);
    } else setMeta({ ...meta, list: rest });
  }, [meta, loadProfile]);
  const renameProfile = useCallback((id: string, name: string) => setMeta((m) => ({ ...m, list: m.list.map((p) => (p.id === id ? { ...p, name: name.trim() || p.name } : p)) })), []);
  const exportProfile = useCallback(() => exportable(s), [s]);
  const importProfile = useCallback((text: string) => {
    const data = parseImport(text, todayIso());
    if (!data) return false;
    setS(data); return true;
  }, []);

  return (
    <PlanContext.Provider value={{ ...s, weeks, fitness, track, current, drift, sessionsByDate, update, moveSession, resetMove, addFeedback, logRun, removeLog, setGoal, ready, picked, pickProfile, openPicker, profiles: meta.list, activeId: meta.active, switchProfile, newProfile, deleteProfile, renameProfile, exportProfile, importProfile, applyCoachAnswer, undoCoachAnswer }}>
      {children}
    </PlanContext.Provider>
  );
}
