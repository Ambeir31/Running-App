import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { buildPlan } from '@/domain/planner';
import { vdotFromRace } from '@/domain/fitness';
import { Availability, Goal, Session, Week } from '@/domain/types';
import { todayIso } from '@/lib/dates';

export interface Feedback { date: string; rpe: number; fatigue: number; pain: string[]; note: string }
export type Placed = Session & { origDate: string };
interface Stored { goal: Goal; avail: Availability; maxHr: number; weeklyKm: number; longestRunKm: number; vdot: number; moves: Record<string, string>; feedback: Feedback[] }

const DEFAULTS: Stored = {
  goal: {
    raceDate: '2027-03-21', distanceKm: 42.195, name: 'Marathon Gent', targetTimeMin: 225,
    sideRaces: [{ date: '2026-12-27', name: 'Trailrun Bastenaken', km: 18, priority: 'B' }],
  },
  avail: { runDays: [0, 1, 2, 3, 4, 5, 6], unavailable: [], maxRunDays: 4, strengthPerWeek: 2 },
  maxHr: 198, weeklyKm: 35, longestRunKm: 17,
  vdot: vdotFromRace(8360, 35.5),
  moves: {}, feedback: [],
};
const KEY = 'running-app/v1';

interface Ctx extends Stored {
  weeks: Week[]; sessionsByDate: Record<string, Placed[]>;
  update: (patch: Partial<Stored>) => void;
  moveSession: (s: Placed, to: string) => void;
  addFeedback: (f: Feedback) => void;
  ready: boolean;
}
const PlanContext = createContext<Ctx>(null as unknown as Ctx);
export const usePlan = () => useContext(PlanContext);

export function PlanProvider({ children }: { children: React.ReactNode }) {
  const [s, setS] = useState<Stored>(DEFAULTS);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((raw) => { if (raw) setS({ ...DEFAULTS, ...JSON.parse(raw) }); }).finally(() => setReady(true));
  }, []);
  useEffect(() => { if (ready) AsyncStorage.setItem(KEY, JSON.stringify(s)); }, [s, ready]);

  const weeks = useMemo(
    () => buildPlan(s.goal, { weeklyKm: s.weeklyKm, longestRunKm: s.longestRunKm, vdot: s.vdot, maxHr: s.maxHr }, s.avail, todayIso()),
    [s.goal, s.avail, s.weeklyKm, s.longestRunKm, s.vdot, s.maxHr]
  );

  const sessionsByDate = useMemo(() => {
    const m: Record<string, Placed[]> = {};
    weeks.flatMap((w) => w.sessions).forEach((x) => {
      const date = s.moves[x.date + '|' + x.type] ?? x.date;
      (m[date] ??= []).push({ ...x, date, origDate: x.date });
    });
    return m;
  }, [weeks, s.moves]);

  const update = useCallback((patch: Partial<Stored>) => setS((p) => ({ ...p, ...patch })), []);
  const moveSession = useCallback((sess: Placed, to: string) => {
    setS((p) => ({ ...p, moves: { ...p.moves, [`${sess.origDate}|${sess.type}`]: to } }));
  }, []);
  const addFeedback = useCallback((f: Feedback) => setS((p) => ({ ...p, feedback: [...p.feedback.filter((x) => x.date !== f.date), f] })), []);

  return <PlanContext.Provider value={{ ...s, weeks, sessionsByDate, update, moveSession, addFeedback, ready }}>{children}</PlanContext.Provider>;
}
