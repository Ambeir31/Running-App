import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { assess, Assessment, autoLogs, expectedNow, levelDrift, logsToActivities } from '@/domain/activities';
import { applyEdits, CoachAnswer } from '@/domain/adjust';
import { buildPlan } from '@/domain/planner';
import { applyCoach, CoachResult, undoCoach } from './coach';
import { planTrack, Track } from '@/domain/programs';
import { Fitness, Goal, RunLog, Session, Week } from '@/domain/types';
import { todayIso } from '@/lib/dates';
import { AppState } from 'react-native';
import { AccountLink, changePassword, deleteAccount, pull, push, Relogin, signIn, signOut } from '@/integrations/account';
import { loadConfig } from '@/integrations/config';
import { unlinkGarmin } from '@/integrations/garmin';
import { exportable, Feedback, fitnessOf, MAIN_ID, mergeStored, neutralData, newId, normalize, parseImport, ProfileList, ProfileMeta, PROFILES_KEY, profileKey, Stored, SyncPayload } from './profiles';

export type { Feedback };
export type Placed = Session & { origDate: string; manual?: boolean };
export interface SyncStatus { state: 'off' | 'busy' | 'ok' | 'error' | 'relogin'; at?: number; msg?: string }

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
  newProfile: (name: string, account?: AccountLink) => void;
  /** The account of the active profile (without the login token). */
  account?: { user: string; syncedAt?: number };
  sync: SyncStatus;
  syncNow: () => void;
  /** Log in (or `create` an account): the profile comes from the server; returns an error text. */
  login: (user: string, pass: string) => Promise<string | undefined>;
  /** Make an account for the active profile and put its data online. */
  createAccount: (user: string, pass: string) => Promise<string | undefined>;
  /** Log in again after the session expired (same account). */
  relogin: (pass: string) => Promise<string | undefined>;
  /** Save, log out and remove the profile from this device (it stays online). */
  logout: () => Promise<void>;
  changePw: (pass: string, next: string) => Promise<string | undefined>;
  /** Delete the account and its online data (and unlink Garmin), then the local profile. */
  removeAccount: (pass: string) => Promise<string | undefined>;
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
  /** The next change of `s` came from loading or from the server: do not send it back online. */
  const skipPush = useRef(true);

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

  // Runs from Garmin (synced or imported) are logged by themselves: planned trainings ticked off, other runs as extras.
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
    skipPush.current = !fresh || !!fresh.onboarded; // a brand-new profile is sent at its first change anyway
    setS(normalize(data, todayIso())); loadedId.current = id; setReady(true);
  }, []);
  const pickProfile = useCallback((id: string) => { if (id !== meta.active) { setMeta((m) => ({ ...m, active: id })); loadProfile(id); } setPicked(true); }, [meta, loadProfile]);
  const openPicker = useCallback(() => setPicked(false), []);
  const switchProfile = useCallback((id: string) => {
    if (id === meta.active || !meta.list.some((p) => p.id === id)) return;
    setMeta((m) => ({ ...m, active: id })); loadProfile(id);
  }, [meta, loadProfile]);
  const newProfile = useCallback((name: string, account?: AccountLink) => {
    const id = newId();
    setMeta((m) => ({ active: id, list: [...m.list, { id, name: name.trim() || 'Nieuw profiel', ...(account ? { account } : {}) }] }));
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


  // ---- Accounts: the active profile is saved online and pulled on every device. ----
  const [sync, setSync] = useState<SyncStatus>({ state: 'off' });
  const sRef = useRef(s); const metaRef = useRef(meta);
  useEffect(() => { sRef.current = s; metaRef.current = meta; });
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPull = useRef(0);
  const acct = meta.list.find((p) => p.id === meta.active)?.account;
  const activeName = meta.list.find((p) => p.id === meta.active)?.name;
  const setAccount = useCallback((id: string, a: AccountLink | undefined) =>
    setMeta((m) => ({ ...m, list: m.list.map((p) => (p.id === id ? { ...p, account: a } : p)) })), []);
  const linkOf = (id: string) => metaRef.current.list.find((p) => p.id === id)?.account;
  const fail = useCallback((id: string, e: unknown) => {
    if (e instanceof Relogin) { const a = linkOf(id); if (a) setAccount(id, { ...a, token: '' }); setSync({ state: 'relogin', msg: 'Je sessie is verlopen. Log opnieuw in om verder te bewaren.' }); }
    else setSync((x) => ({ ...x, state: 'error', msg: e instanceof Error ? e.message : 'Bewaren mislukt.' }));
  }, [setAccount]);

  const pushNow = useCallback(async () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const id = loadedId.current; const a = id ? linkOf(id) : undefined;
    if (!id || !a?.token || !dirty.current) return;
    const sent = sRef.current; dirty.current = false;
    setSync((x) => ({ ...x, state: 'busy' }));
    try {
      const name = metaRef.current.list.find((p) => p.id === id)?.name ?? '';
      const r = await push<SyncPayload>((await loadConfig()).bridge, a.token, { name, stored: sent }, a.syncedAt ?? 0);
      if (r.conflict?.data) {
        // Another device saved in between: keep both, then save the result.
        setAccount(id, { ...a, syncedAt: r.conflict.updatedAt });
        if (loadedId.current === id) { dirty.current = true; setS(mergeStored(sRef.current, normalize(r.conflict.data.stored, todayIso()), todayIso())); }
        return;
      }
      setAccount(id, { ...a, syncedAt: r.updatedAt });
      if (sRef.current !== sent) dirty.current = true; // changed while sending: the effect sends again
      setSync({ state: 'ok', at: Date.now() });
    } catch (e) { dirty.current = true; fail(id, e); }
  }, [setAccount, fail]);

  const pullNow = useCallback(async () => {
    const id = loadedId.current; const a = id ? linkOf(id) : undefined;
    if (!id || !a?.token) return;
    lastPull.current = Date.now();
    setSync((x) => ({ ...x, state: 'busy' }));
    try {
      const r = await pull<SyncPayload>((await loadConfig()).bridge, a.token);
      if (loadedId.current !== id) return;
      if (r.data && r.updatedAt > (a.syncedAt ?? 0)) {
        const remote = normalize(r.data.stored, todayIso());
        setAccount(id, { ...a, syncedAt: r.updatedAt });
        if (r.data.name) setMeta((m) => ({ ...m, list: m.list.map((p) => (p.id === id ? { ...p, name: r.data!.name } : p)) }));
        if (dirty.current) setS(mergeStored(sRef.current, remote, todayIso()));
        else { skipPush.current = true; setS(remote); }
      } else if (!r.data) dirty.current = true;
      if (dirty.current) await pushNow(); else setSync({ state: 'ok', at: Date.now() });
    } catch (e) { fail(id, e); }
  }, [setAccount, fail, pushNow]);

  // Every change is saved online a moment later (and at once when the app goes to the background).
  useEffect(() => {
    if (!ready || loadedId.current !== meta.active) return;
    if (skipPush.current) { skipPush.current = false; return; }
    dirty.current = true;
    if (!acct?.token) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { pushNow(); }, 2500);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, ready, activeName]);
  // Opening the profile, and coming back to the app: fetch what other devices saved.
  useEffect(() => {
    if (!ready || !acct?.token) { if (!acct) setTimeout(() => setSync({ state: 'off' }), 0); return; }
    const t = setTimeout(() => { pullNow(); }, 0);
    const back = () => { if (Date.now() - lastPull.current > 60_000) pullNow(); };
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') back(); else pushNow(); });
    const onVis = () => { if (document.visibilityState === 'visible') back(); else pushNow(); };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);
    return () => { clearTimeout(t); sub.remove(); if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, meta.active, acct?.token]);

  const login = useCallback(async (user: string, pass: string) => {
    try {
      const bridge = (await loadConfig()).bridge;
      const link = await signIn(bridge, user, pass, false);
      const r = await pull<SyncPayload>(bridge, link.token);
      const m = metaRef.current;
      const same = m.list.find((p) => p.account?.user === link.user);
      // An untouched first profile on a new device is replaced instead of kept next to it.
      const blank = m.list.length === 1 && !m.list[0].account && !sRef.current.onboarded ? m.list[0] : undefined;
      const id = same?.id ?? blank?.id ?? newId();
      const name = r.data?.name || same?.name || link.user;
      const account = { ...link, syncedAt: r.updatedAt };
      setMeta({ active: id, list: same || blank ? m.list.map((p) => (p.id === id ? { ...p, name, account } : p)) : [...m.list, { id, name, account }] });
      skipPush.current = true; dirty.current = false;
      await loadProfile(id, r.data ? normalize(r.data.stored, todayIso()) : neutralData(todayIso()));
      setPicked(true); setSync({ state: 'ok', at: Date.now() });
      return undefined;
    } catch (e) { return e instanceof Error ? e.message : 'Inloggen mislukt.'; }
  }, [loadProfile]);

  const createAccount = useCallback(async (user: string, pass: string) => {
    try {
      const link = await signIn((await loadConfig()).bridge, user, pass, true);
      setAccount(metaRef.current.active, { ...link, syncedAt: 0 });
      dirty.current = true;
      setTimeout(() => { pushNow(); }, 0);
      return undefined;
    } catch (e) { return e instanceof Error ? e.message : 'Account maken mislukt.'; }
  }, [setAccount, pushNow]);

  const relogin = useCallback(async (pass: string) => {
    const id = metaRef.current.active; const a = linkOf(id);
    if (!a) return 'Geen account.';
    try {
      const link = await signIn((await loadConfig()).bridge, a.user, pass, false);
      setAccount(id, { ...a, token: link.token });
      setSync({ state: 'ok' });
      return undefined;
    } catch (e) { return e instanceof Error ? e.message : 'Inloggen mislukt.'; }
  }, [setAccount]);

  const logout = useCallback(async () => {
    const id = metaRef.current.active; const a = linkOf(id);
    await pushNow();
    if (a?.token) await signOut((await loadConfig()).bridge, a.token);
    deleteProfile(id);
  }, [pushNow, deleteProfile]);

  const changePw = useCallback(async (pass: string, next: string) => {
    const a = linkOf(metaRef.current.active);
    if (!a?.token) return 'Log eerst opnieuw in.';
    try { await changePassword((await loadConfig()).bridge, a.token, pass, next); return undefined; } catch (e) { return e instanceof Error ? e.message : 'Mislukt.'; }
  }, []);

  const removeAccount = useCallback(async (pass: string) => {
    const id = metaRef.current.active; const a = linkOf(id);
    if (!a?.token) return 'Log eerst opnieuw in.';
    try {
      const bridge = (await loadConfig()).bridge;
      await deleteAccount(bridge, a.token, pass);
      const g = sRef.current.garmin;
      if (g) await unlinkGarmin(bridge, g.key).catch(() => undefined);
      deleteProfile(id);
      return undefined;
    } catch (e) { return e instanceof Error ? e.message : 'Verwijderen mislukt.'; }
  }, [deleteProfile]);

  return (
    <PlanContext.Provider value={{ ...s, weeks, fitness, track, current, drift, sessionsByDate, update, moveSession, resetMove, addFeedback, logRun, removeLog, setGoal, ready, picked, pickProfile, openPicker, profiles: meta.list, activeId: meta.active, account: acct ? { user: acct.user, syncedAt: acct.syncedAt } : undefined, sync, syncNow: pullNow, login, createAccount, relogin, logout, changePw, removeAccount, switchProfile, newProfile, deleteProfile, renameProfile, exportProfile, importProfile, applyCoachAnswer, undoCoachAnswer }}>
      {children}
    </PlanContext.Provider>
  );
}
