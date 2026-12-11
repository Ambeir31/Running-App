import type { AgendaEvent } from './agenda';

/**
 * Reads the text the iPhone shortcut "Agenda naar Running Coach" copies: one line per event,
 * "start | end | title". Dates may be ISO 8601 (2026-12-14T17:00:00+01:00) or the phone's
 * default text format (14 dec. 2026 om 17:00, 14/12/2026 17:00, Dec 14, 2026 at 5:00 PM).
 * Times are kept as the phone's local time. All-day events (00:00 to 23:59) get a date-only
 * start and an exclusive end, like the rest of the agenda code.
 */
const MONTHS: Record<string, number> = {
  jan: 1, januari: 1, january: 1, feb: 2, februari: 2, february: 2, mrt: 3, maart: 3, mar: 3, march: 3, apr: 4, april: 4,
  mei: 5, may: 5, jun: 6, juni: 6, june: 6, jul: 7, juli: 7, july: 7, aug: 8, augustus: 8, august: 8,
  sep: 9, sept: 9, september: 9, okt: 10, oktober: 10, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};
const p2 = (n: number) => String(n).padStart(2, '0');

interface Stamp { date: string; time?: string }

function hhmm(h: string, m: string, ampm?: string): string | undefined {
  let hh = Number(h); const mm = Number(m);
  if (ampm) { const pm = /p/i.test(ampm); if (hh === 12) hh = pm ? 12 : 0; else if (pm) hh += 12; }
  return hh <= 23 && mm <= 59 ? `${p2(hh)}:${p2(mm)}` : undefined;
}
const valid = (y: number, mo: number, d: number) => y > 1900 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31;

/** One date (with or without time) in any of the formats above. */
export function parseStamp(raw: string): Stamp | undefined {
  const t = raw.trim().toLowerCase().replace(/ | /g, ' ');
  const time = /(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*([ap]\.?\s?m\.?)?/;
  let m = /^(\d{4})-(\d{2})-(\d{2})(?:[t ](\d{2}):(\d{2}))?/.exec(t); // ISO
  if (m) return valid(+m[1], +m[2], +m[3]) ? { date: `${m[1]}-${m[2]}-${m[3]}`, time: m[4] ? `${m[4]}:${m[5]}` : undefined } : undefined;
  const tm = (rest: string) => { const x = time.exec(rest); return x ? hhmm(x[1], x[2], x[3]) : undefined; };
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(.*)$/.exec(t); // 14/12/2026 or 14-12-2026 (day first)
  if (m) return valid(+m[3], +m[2], +m[1]) ? { date: `${m[3]}-${p2(+m[2])}-${p2(+m[1])}`, time: tm(m[4]) } : undefined;
  m = /^(?:[a-zé]+\.?,?\s+)?(\d{1,2})\.?\s+([a-zé]+)\.?,?\s+(\d{4})(.*)$/.exec(t); // (ma) 14 dec. 2026 om 17:00
  if (m && MONTHS[m[2]]) return valid(+m[3], MONTHS[m[2]], +m[1]) ? { date: `${m[3]}-${p2(MONTHS[m[2]])}-${p2(+m[1])}`, time: tm(m[4]) } : undefined;
  m = /^(?:[a-z]+,?\s+)?([a-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})(.*)$/.exec(t); // Dec 14, 2026 at 5:00 PM
  if (m && MONTHS[m[1]]) return valid(+m[3], MONTHS[m[1]], +m[2]) ? { date: `${m[3]}-${p2(MONTHS[m[1]])}-${p2(+m[2])}`, time: tm(m[4]) } : undefined;
  return undefined;
}

const nextDay = (d: string) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };
const idOf = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return `ip-${(h >>> 0).toString(36)}`; };

/** Events between `from` and `to` (YYYY-MM-DD, inclusive) found in the copied text. */
export function parseShortcutText(text: string, from: string, to: string): AgendaEvent[] {
  const out: AgendaEvent[] = []; const seen = new Set<string>();
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const parts = line.split(/\s*[|;\t]\s*/);
    if (parts.length < 2) continue;
    const a = parseStamp(parts[0]), b = parseStamp(parts[1]);
    if (!a || !b) continue;
    const title = parts.slice(2).join(' | ').trim() || 'Afspraak';
    const allDay = (!a.time || a.time === '00:00') && (!b.time || b.time === '23:59' || (b.time === '00:00' && b.date > a.date));
    const start = allDay ? a.date : `${a.date}T${a.time}`;
    const end = allDay ? (b.time === '00:00' && b.date > a.date ? b.date : nextDay(b.date)) : `${b.date}T${b.time ?? '23:59'}`;
    if (end <= start && !allDay) continue;
    if (a.date > to || (allDay ? end <= from : b.date < from)) continue;
    const id = idOf(`${start}|${end}|${title}`);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, start, end, allDay, busy: true, title, src: 'iphone' });
  }
  return out.sort((x, y) => x.start.localeCompare(y.start));
}

/** True when the text looks like it came from the shortcut (so a wrong clipboard gets a clear message). */
export const looksLikeShortcut = (text: string) => parseShortcutText(text, '1900-01-01', '2999-12-31').length > 0;
