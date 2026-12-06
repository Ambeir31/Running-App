import { Availability, Fitness, Goal, Session, Week } from './types';

const DAY = 86400000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const parse = (s: string) => new Date(s + 'T00:00:00Z');
const mondayOf = (d: Date) => new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY);

function isAvailable(date: Date, a: Availability): boolean {
  if (!a.runDays.includes(date.getUTCDay())) return false;
  const s = iso(date);
  return !a.unavailable.some((r) => s >= r.from && s <= r.to);
}

/** Build a week-by-week plan from `today` up to the race. */
export function buildPlan(goal: Goal, fitness: Fitness, avail: Availability, today: string): Week[] {
  const race = parse(goal.raceDate);
  const first = mondayOf(parse(today));
  const totalWeeks = Math.max(1, Math.ceil((race.getTime() - first.getTime()) / (7 * DAY)));
  const peakKm = Math.max(fitness.weeklyKm, Math.min(goal.distanceKm > 30 ? 65 : 40, fitness.weeklyKm * 1.8));
  const weeks: Week[] = [];
  let km = Math.max(fitness.weeklyKm, 10);

  for (let i = 0; i < totalWeeks; i++) {
    const start = new Date(first.getTime() + i * 7 * DAY);
    const weeksLeft = totalWeeks - i;
    const phase: Week['phase'] =
      weeksLeft <= 3 ? 'taper' : weeksLeft <= 6 ? 'peak' : i < totalWeeks / 3 ? 'base' : 'build';

    if (phase === 'taper') km = peakKm * (weeksLeft === 3 ? 0.75 : weeksLeft === 2 ? 0.6 : 0.4);
    else if ((i + 1) % 4 === 0) km = km * 0.8; // recovery week
    else km = Math.min(peakKm, km * 1.1); // max +10%/week

    const days = [0, 1, 2, 3, 4, 5, 6]
      .map((o) => new Date(start.getTime() + o * DAY))
      .filter((d) => d <= race && d >= parse(today) && isAvailable(d, avail));
    weeks.push({ start: iso(start), phase, targetKm: Math.round(km), sessions: distribute(days, km, phase, goal, fitness, i) });
  }
  return weeks;
}

function distribute(days: Date[], km: number, phase: Week['phase'], goal: Goal, f: Fitness, idx: number): Session[] {
  if (days.length === 0) return [];
  const sessions: Session[] = [];
  const longKm = Math.min(32, Math.max(f.longestRunKm, km * 0.35));
  const quality = days.length >= 3 && phase !== 'taper' ? 1 : 0;
  const last = days[days.length - 1];
  let remaining = km - longKm;
  const others = days.length - 1;
  days.forEach((d, k) => {
    const isLong = d === last;
    if (isLong) {
      sessions.push({ date: iso(d), type: 'long', km: Math.round(longKm), note: 'Rustige lange duurloop' });
    } else if (quality && k === Math.floor(others / 2)) {
      sessions.push({ date: iso(d), type: idx % 2 ? 'tempo' : 'interval', km: Math.round(remaining / others), note: idx % 2 ? 'Tempoloop' : 'Intervallen (piste aanbevolen)' });
    } else {
      sessions.push({ date: iso(d), type: 'easy', km: Math.round(remaining / others), note: 'Rustige duurloop' });
    }
  });
  const race = goal.raceDate;
  return sessions.filter((s) => s.date <= race);
}
