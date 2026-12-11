import { Agenda, freeSlots, Slot } from './agenda';
import { Session, Week } from './types';

/**
 * Fit the plan into the person's agenda, week by week, without changing the plan itself:
 * - a training that fits on its day stays there;
 * - otherwise it moves to another free day of the same week (never into the past, never
 *   two hard days in a row, the long run to the day with the most time, no leg-heavy
 *   strength the day before the long run);
 * - an easy run with no room anywhere is shortened to the largest free block (min. 20 min);
 * - if nothing works it is marked "no time" and left where it was.
 * Manual moves always win. Every training gets a suggested time slot.
 */
export interface FitInfo {
  /** Suggested time (minutes after midnight). */
  slot?: Slot;
  /** Shortened to this many minutes of running. */
  short?: number;
  noTime?: boolean;
  /** Moved by the agenda fit. */
  auto?: boolean;
  /** Manually placed on a day without enough time. */
  conflict?: boolean;
}
export interface Fit { moves: Record<string, string>; info: Record<string, FitInfo> }

type A = Pick<Agenda, 'events' | 'window' | 'blockAllDay'> & { prefer?: Prefer };
const keyOf = (s: Session) => `${s.date}|${s.type}`;
const HARD = new Set(['long', 'tempo', 'interval', 'race']);
const RUN = new Set(['easy', 'long', 'tempo', 'interval', 'runwalk', 'race']);
const addDays = (iso: string, n: number) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dist = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;

/** Minutes a training takes in the agenda: the session itself + 15 min to change and shower. */
export function needMinutes(s: Session, est: (s: Session) => number): number {
  if (s.type === 'rest') return 0;
  return Math.max(20, est(s)) + (s.type === 'strength' ? 10 : 15);
}

/** Free gaps left in the free blocks after what is already booked that day. */
function gaps(slots: Slot[], booked: Slot[]): Slot[] {
  const out: Slot[] = [];
  const bs = [...booked].sort((x, y) => x.from - y.from);
  for (const f of slots) {
    let t = f.from;
    for (const b of bs) { if (b.to <= t || b.from >= f.to) continue; if (b.from > t) out.push({ from: t, to: b.from }); t = Math.max(t, b.to); }
    if (f.to > t) out.push({ from: t, to: f.to });
  }
  return out;
}

export type Prefer = 'ochtend' | 'middag' | 'avond';
/**
 * Suggested time in a gap that fits `need`, by preference: morning = as early as possible,
 * midday = closest to 12:00, evening = from 17:30 on (or as late as possible).
 */
function placeSlot(slots: Slot[], booked: Slot[], need: number, prefer: Prefer = 'avond'): Slot | undefined {
  const fit = gaps(slots, booked).filter((g) => g.to - g.from >= need);
  if (!fit.length) return undefined;
  const at = (g: Slot, want: number) => Math.min(Math.max(g.from, want), g.to - need);
  const want = prefer === 'ochtend' ? 0 : prefer === 'middag' ? 12 * 60 - need / 2 : 17 * 60 + 30;
  const cost = (g: Slot) => { const t = at(g, want); return prefer === 'ochtend' ? t : prefer === 'middag' ? Math.abs(t - want) : t >= want ? t - want : (want - t) * 2; };
  const best = fit.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  const raw = at(best, want); const round = Math.ceil(raw / 5) * 5; // a time on 5 minutes reads better
  const t = round <= best.to - need ? round : raw;
  return { from: t, to: t + need };
}

export function fitToAgenda(
  weeks: Week[], agenda: A, manual: Record<string, string>, today: string, raceDate: string,
  est: (s: Session) => number, runDays: number[] = [0, 1, 2, 3, 4, 5, 6], auto = true,
): Fit {
  const moves: Record<string, string> = {}; const info: Record<string, FitInfo> = {};
  const slotsCache = new Map<string, Slot[]>();
  const slotsOf = (d: string) => { if (!slotsCache.has(d)) slotsCache.set(d, freeSlots(d, agenda)); return slotsCache.get(d)!; };
  const free = (d: string, booked: Slot[]) => Math.max(0, ...gaps(slotsOf(d), booked).map((g) => g.to - g.from));
  const prefer = agenda.prefer ?? 'avond';

  for (const w of weeks) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(w.start, i));
    const placed: Record<string, Session[]> = Object.fromEntries(days.map((d) => [d, []]));
    const booked: Record<string, Slot[]> = Object.fromEntries(days.map((d) => [d, []]));
    const at = (s: Session) => manual[keyOf(s)] ?? moves[keyOf(s)] ?? s.date;
    const book = (s: Session, d: string, need: number) => {
      const slot = placeSlot(slotsOf(d), booked[d] ?? [], need, prefer);
      if (slot) (booked[d] ??= []).push(slot);
      (placed[d] ??= []).push(s);
      return slot;
    };
    const sessions = w.sessions.filter((s) => s.type !== 'rest');
    // Fixed first: the race, manual moves, the past. Then hard sessions, easy runs, strength.
    const rank = (s: Session) => (s.type === 'race' || manual[keyOf(s)] || s.date < today ? 0 : s.type === 'long' ? 1 : HARD.has(s.type) ? 2 : RUN.has(s.type) ? 3 : 4);
    const order = [...sessions].sort((a, b) => rank(a) - rank(b) || a.date.localeCompare(b.date));

    const hardNear = (d: string, s: Session) => HARD.has(s.type) && [addDays(d, -1), addDays(d, 1)].some((n) => (placed[n] ?? []).some((x) => HARD.has(x.type)));
    const longTomorrow = (d: string) => order.some((x) => x.type === 'long' && at(x) === addDays(d, 1));
    const fits = (d: string, s: Session, need: number) =>
      (placed[d] ?? []).every((x) => (RUN.has(s.type) ? !RUN.has(x.type) : x.type !== s.type)) &&
      !hardNear(d, s) && !(s.type === 'strength' && longTomorrow(d)) && free(d, booked[d] ?? []) >= need;
    const okDay = (d: string, s: Session, need: number) => d >= today && d <= raceDate && fits(d, s, need);

    for (const s of order) {
      const k = keyOf(s); const need = needMinutes(s, est); const d0 = at(s);
      if (rank(s) === 0 || !auto) {
        const slot = book(s, d0, need);
        info[k] = { slot, conflict: !!manual[k] && !slot };
        continue;
      }
      if (fits(d0, s, need)) {
        info[k] = { slot: book(s, d0, need) }; continue;
      }
      const cands = days.filter((d) => d !== d0 && okDay(d, s, need));
      const pref = (d: string) => (RUN.has(s.type) && !runDays.includes(new Date(d + 'T00:00:00Z').getUTCDay()) ? 10 : 0);
      cands.sort((a, b) => s.type === 'long'
        ? pref(a) - pref(b) || free(b, booked[b] ?? []) - free(a, booked[a] ?? []) || dist(a, d0) - dist(b, d0)
        : pref(a) - pref(b) || dist(a, d0) - dist(b, d0) || a.localeCompare(b));
      if (cands.length) { moves[k] = cands[0]; info[k] = { slot: book(s, cands[0], need), auto: true }; continue; }
      if (s.type === 'easy') {
        // Shorten to the largest free block of a free day (at least 20 min of running).
        const opts = [d0, ...days.filter((d) => d !== d0)].filter((d) => d >= today && d <= raceDate && (placed[d] ?? []).every((x) => !RUN.has(x.type)) && free(d, booked[d] ?? []) >= 35);
        opts.sort((a, b) => free(b, booked[b] ?? []) - free(a, booked[a] ?? []));
        if (opts.length) {
          const d = opts[0]; const run = free(d, booked[d] ?? []) - 15;
          if (d !== d0) moves[k] = d;
          info[k] = { slot: book(s, d, run + 15), short: run, auto: d !== d0 }; continue;
        }
      }
      book(s, d0, 0);
      info[k] = { noTime: true };
    }
  }
  return { moves, info };
}
