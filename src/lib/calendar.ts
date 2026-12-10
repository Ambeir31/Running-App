import { Session } from '../domain/types';

/** Pure helpers for the calendar views (dates are ISO "YYYY-MM-DD", weeks start on Monday). */
const D = (iso: string) => new Date(iso + 'T00:00:00Z');
const iso = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (s: string, n: number) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
export const mondayOf = (s: string) => addDays(s, -((D(s).getUTCDay() + 6) % 7));
export const weekDays = (s: string) => Array.from({ length: 7 }, (_, i) => addDays(mondayOf(s), i));
export const addMonths = (s: string, n: number) => { const d = D(s.slice(0, 8) + '01'); d.setUTCMonth(d.getUTCMonth() + n); return iso(d); };

/** Weeks (rows of 7 dates) covering the month of `s`; days outside the month are included. */
export function monthGrid(s: string): string[][] {
  const first = s.slice(0, 8) + '01';
  const next = addMonths(first, 1);
  const rows: string[][] = [];
  for (let m = mondayOf(first); m < next; m = addDays(m, 7)) rows.push(weekDays(m));
  return rows;
}

const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
const MON = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
export const monthTitle = (s: string) => `${MONTHS[D(s).getUTCMonth()]} ${D(s).getUTCFullYear()}`;
export const dayNum = (s: string) => D(s).getUTCDate();
export function weekTitle(s: string): string {
  const [a, b] = [mondayOf(s), addDays(mondayOf(s), 6)];
  return D(a).getUTCMonth() === D(b).getUTCMonth() ? `${dayNum(a)}–${dayNum(b)} ${MON[D(b).getUTCMonth()]}` : `${dayNum(a)} ${MON[D(a).getUTCMonth()]} – ${dayNum(b)} ${MON[D(b).getUTCMonth()]}`;
}

/** Colour per training type: one hue family per kind of effort, race in lime. */
export const TYPE_COLOR: Record<Session['type'], { bg: string; fg: string }> = {
  easy: { bg: '#2E8B57', fg: '#fff' }, runwalk: { bg: '#5E9C76', fg: '#fff' }, long: { bg: '#0F3D2E', fg: '#fff' },
  tempo: { bg: '#C77700', fg: '#fff' }, interval: { bg: '#B3382B', fg: '#fff' }, strength: { bg: '#4F5D7A', fg: '#fff' },
  race: { bg: '#C8F53C', fg: '#082A1E' }, rest: { bg: '#E2E9E4', fg: '#5E6C65' },
};
const SHORT: Record<Session['type'], string> = { easy: 'Rustig', runwalk: 'Loop/wandel', long: 'Lang', tempo: 'Tempo', interval: 'Interval', strength: 'Kracht', race: 'Wedstrijd', rest: 'Rust' };

/** Compact label for a month cell, e.g. "Lang 16k", "Rustig 8k", "Kracht", "Loop/wandel 24′". */
export function shortLabel(s: Session, short?: number): string {
  if (s.type === 'strength' || s.type === 'rest' || s.type === 'race') return SHORT[s.type];
  if (s.type === 'runwalk' || short) return `${SHORT[s.type]} ${short ?? s.minutes}′`;
  return `${SHORT[s.type]} ${Math.round(s.km * 10) / 10}k`;
}

/** Very short label for a month cell (fits a phone column): "8k", "L16", "T9", "I8", "Kr", "24′", "⚑". */
export function tinyLabel(s: Session, short?: number): string {
  const km = `${Math.round(s.km)}`;
  if (short) return `${short}′`;
  return { easy: `${km}k`, long: `L${km}`, tempo: `T${km}`, interval: `I${km}`, strength: 'Kr', runwalk: `${s.minutes ?? 0}′`, race: '⚑', rest: '' }[s.type];
}
