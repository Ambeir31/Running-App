import { AgendaEvent, DEFAULT_WINDOW } from './agenda';
import { fitToAgenda } from './agendaFit';
import { vdotFromRace } from './fitness';
import { buildPlan } from './planner';
import { Goal, Session, Week } from './types';

const est = (s: Session) => (s.minutes ? s.minutes : s.type === 'strength' ? 40 : Math.round(s.km * 6));
const TODAY = '2026-12-14'; // Monday
const RACE = '2027-03-21';
const sess = (date: string, type: Session['type'], km = 8): Session => ({ date, type, km, note: '' });
const week = (...s: Session[]): Week => ({ start: TODAY, phase: 'build', targetKm: 0, sessions: s });
const busyDay = (date: string, id = date): AgendaEvent => ({ id, start: date, end: next(date), allDay: true, busy: true, title: 'Vol' });
const timed = (date: string, from: string, to: string): AgendaEvent => ({ id: date + from, start: `${date}T${from}`, end: `${date}T${to}`, allDay: false, busy: true, title: 'Werk' });
const next = (d: string) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };
const ag = (events: AgendaEvent[]) => ({ events, window: DEFAULT_WINDOW, blockAllDay: {} });
const HARD = new Set(['long', 'tempo', 'interval', 'race']);

describe('fitToAgenda', () => {
  it('changes nothing with an empty agenda', () => {
    const goal: Goal = { raceDate: RACE, distanceKm: 42.195, name: 'Marathon' };
    const weeks = buildPlan(goal, { weeklyKm: 35, longestRunKm: 17, vdot: vdotFromRace(8360, 35.5), maxHr: 198 }, { runDays: [0, 1, 2, 3, 4, 5, 6], unavailable: [], maxRunDays: 4, strengthPerWeek: 2 }, '2026-12-07');
    const f = fitToAgenda(weeks, ag([]), {}, TODAY, RACE, est);
    expect(f.moves).toEqual({});
    expect(Object.values(f.info).some((i) => i.noTime)).toBe(false);
    // every training gets a suggested time inside the window
    const slot = f.info[`${weeks[2].sessions[0].date}|${weeks[2].sessions[0].type}`].slot!;
    expect(slot.from).toBeGreaterThanOrEqual(360);
  });

  it('moves a training from a full day to the nearest free day of the week', () => {
    const w = week(sess('2026-12-15', 'easy'), sess('2026-12-17', 'tempo'), sess('2026-12-20', 'long', 16));
    const f = fitToAgenda([w], ag([busyDay('2026-12-15')]), {}, TODAY, RACE, est);
    expect(f.moves['2026-12-15|easy']).toBe('2026-12-14');
    expect(f.info['2026-12-15|easy'].auto).toBe(true);
    expect(f.moves['2026-12-17|tempo']).toBeUndefined();
  });

  it('never puts two hard days next to each other and gives the long run the most time', () => {
    const w = week(sess('2026-12-16', 'tempo'), sess('2026-12-20', 'long', 16), sess('2026-12-18', 'easy'));
    // Sunday is full; Saturday has 2 hours, Friday the whole day.
    const f = fitToAgenda([w], ag([busyDay('2026-12-20'), timed('2026-12-19', '06:00', '19:30')]), {}, TODAY, RACE, est);
    const longDay = f.moves['2026-12-20|long'];
    expect(longDay).toBeDefined();
    const days = { long: longDay, tempo: f.moves['2026-12-16|tempo'] ?? '2026-12-16' };
    const gap = Math.abs(Date.parse(days.long) - Date.parse(days.tempo)) / 86400000;
    expect(gap).toBeGreaterThan(1);
    expect(f.info['2026-12-20|long'].slot!.to - f.info['2026-12-20|long'].slot!.from).toBeGreaterThanOrEqual(96 + 15);
  });

  it('shortens an easy run when the week has no full slot, or marks it', () => {
    const days = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
    const tight = days.flatMap((d) => [timed(d, '06:00', '18:00'), timed(d, '18:40', '21:30')]); // 40 min free a day
    const f = fitToAgenda([week(sess('2026-12-15', 'easy', 10))], ag(tight), {}, TODAY, RACE, est);
    expect(f.info['2026-12-15|easy'].short).toBe(25);
    const full = fitToAgenda([week(sess('2026-12-15', 'easy', 10))], ag(days.map((d) => busyDay(d))), {}, TODAY, RACE, est);
    expect(full.info['2026-12-15|easy'].noTime).toBe(true);
    expect(full.moves).toEqual({});
  });

  it('leaves manual moves and the past alone, and flags a manual move onto a full day', () => {
    const w = week(sess('2026-12-15', 'easy'), sess('2026-12-17', 'easy'));
    const f = fitToAgenda([w], ag([busyDay('2026-12-19'), busyDay('2026-12-15')]), { '2026-12-17|easy': '2026-12-19' }, '2026-12-16', RACE, est);
    expect(f.moves['2026-12-17|easy']).toBeUndefined();
    expect(f.info['2026-12-17|easy'].conflict).toBe(true);
    expect(f.moves['2026-12-15|easy']).toBeUndefined(); // in the past
  });

  it('keeps strength away from the day before the long run', () => {
    const w = week(sess('2026-12-17', 'strength', 0), sess('2026-12-20', 'long', 16));
    const f = fitToAgenda([w], ag([busyDay('2026-12-17')]), {}, TODAY, RACE, est);
    expect(f.moves['2026-12-17|strength']).not.toBe('2026-12-19');
    expect(f.moves['2026-12-17|strength']).toBeDefined();
  });

  it('keeps a real plan valid in a busy agenda (weekly club evenings)', () => {
    const goal: Goal = { raceDate: RACE, distanceKm: 21.0975, name: 'Halve' };
    const weeks = buildPlan(goal, { weeklyKm: 25, longestRunKm: 10, vdot: 42, maxHr: 190 }, { runDays: [0, 1, 2, 3, 4, 5, 6], unavailable: [], maxRunDays: 4, strengthPerWeek: 2 }, TODAY);
    const evs: AgendaEvent[] = [];
    for (let d = TODAY; d < RACE; d = next(d)) {
      const wd = new Date(d + 'T00:00:00Z').getUTCDay();
      if (wd >= 1 && wd <= 5) evs.push(timed(d, '07:00', '18:00'));
      if (wd === 2 || wd === 4) evs.push(timed(d, '18:00', '21:30'));
    }
    const f = fitToAgenda(weeks, ag(evs), {}, TODAY, RACE, est);
    for (const w of weeks) {
      const placed = w.sessions.filter((s) => s.type !== 'rest').map((s) => ({ ...s, date: f.moves[`${s.date}|${s.type}`] ?? s.date }));
      const hard = placed.filter((s) => HARD.has(s.type)).map((s) => s.date).sort();
      for (let i = 1; i < hard.length; i++) expect((Date.parse(hard[i]) - Date.parse(hard[i - 1])) / 86400000).toBeGreaterThan(1);
      const runDates = placed.filter((s) => s.type !== 'strength').map((s) => s.date);
      expect(new Set(runDates).size).toBe(runDates.length);
      // Every training that has time got a slot that fits.
      for (const s of w.sessions.filter((x) => x.type !== 'rest' && x.type !== 'race')) {
        const inf = f.info[`${s.date}|${s.type}`];
        if (!inf.noTime) expect(inf.slot).toBeDefined();
      }
    }
  });

  it('suggests a time by preference: evening by default, or morning', () => {
    const w = week(sess('2026-12-15', 'easy'));
    const evs = [timed('2026-12-15', '08:00', '17:00')];
    expect(fitToAgenda([w], ag(evs), {}, TODAY, RACE, est).info['2026-12-15|easy'].slot).toEqual({ from: 17 * 60 + 30, to: 17 * 60 + 30 + 63 });
    expect(fitToAgenda([w], { ...ag(evs), prefer: 'ochtend' }, {}, TODAY, RACE, est).info['2026-12-15|easy'].slot!.from).toBe(360);
    const late = [timed('2026-12-15', '06:00', '19:00')];
    expect(fitToAgenda([w], ag(late), {}, TODAY, RACE, est).info['2026-12-15|easy'].slot!.from).toBe(19 * 60);
  });
});
