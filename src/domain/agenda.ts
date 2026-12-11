/**
 * The person's own agenda (an .ics export from Google, Outlook, Apple...) → free time per day.
 * Times are converted to the device's local time and kept as "YYYY-MM-DDTHH:MM" strings.
 * Pure functions: no files, no network, so everything is testable.
 */
export interface AgendaEvent {
  id: string;
  /** Local start/end "YYYY-MM-DDTHH:MM"; all-day events use "YYYY-MM-DD" with an exclusive end. */
  start: string; end: string;
  allDay: boolean;
  /** false for events marked "free" (TRANSP:TRANSPARENT). */
  busy: boolean;
  title: string;
  /** Where it came from: an imported file/link, Google or Outlook (a refresh replaces only its own). */
  src?: 'file' | 'url' | 'google' | 'outlook' | 'iphone';
}
export interface Agenda {
  events: AgendaEvent[];
  /** Training window: when you could train at all ("HH:MM"). */
  window: { from: string; to: string };
  /** Per all-day event: does it block training? (default: blocks when busy). */
  blockAllDay: Record<string, boolean>;
  /** Adapt the plan automatically (default true). */
  auto?: boolean;
  /** Preferred moment for the suggested time (default evening). */
  prefer?: 'ochtend' | 'middag' | 'avond';
  source: 'file' | 'url' | 'google' | 'outlook' | 'iphone'; url?: string; importedAt: string;
  /** Connected calendars and when they were last read. */
  linked?: { google?: string; outlook?: string; iphone?: string };
  /** Calendar links (iCal/webcal) read again automatically; `linksAt` = last successful read (ms). */
  links?: string[]; linksAt?: number;
}
export interface Slot { from: number; to: number } // minutes after midnight

export const DEFAULT_WINDOW = { from: '06:00', to: '21:30' };

const pad = (n: number) => String(n).padStart(2, '0');
const DAY = 86400000;
export const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + (m || 0); };
export const fmtMin = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const addDaysIso = (iso: string, n: number) => { const d = new Date(iso.slice(0, 10) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const localStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Outlook writes Windows zone names; map the common ones to IANA. */
const WINDOWS_TZ: Record<string, string> = {
  'Romance Standard Time': 'Europe/Brussels', 'W. Europe Standard Time': 'Europe/Amsterdam', 'Central Europe Standard Time': 'Europe/Budapest',
  'GMT Standard Time': 'Europe/London', 'UTC': 'UTC', 'Eastern Standard Time': 'America/New_York', 'Pacific Standard Time': 'America/Los_Angeles',
};

/** Offset (ms) of an IANA zone at a moment, via Intl. undefined when the zone is unknown. */
function tzOffset(tz: string, utcMs: number): number | undefined {
  try {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: WINDOWS_TZ[tz] ?? tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const p = Object.fromEntries(f.formatToParts(new Date(utcMs)).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - utcMs;
  } catch { return undefined; }
}

/** An ICS date(-time) value with its params → local string (or date for all-day). */
export function icsTime(value: string, params: Record<string, string>): { t: string; allDay: boolean } | undefined {
  const v = value.trim();
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return undefined;
  const [, y, mo, d, h, mi, , z] = m;
  if (h === undefined || params.VALUE === 'DATE') return { t: `${y}-${mo}-${d}`, allDay: true };
  const wall = Date.UTC(+y, +mo - 1, +d, +h, +mi);
  if (z) return { t: localStr(new Date(wall)), allDay: false };
  if (params.TZID) {
    const tz = params.TZID.replace(/^"|"$/g, '');
    // Two passes so the offset is the one valid at that local time (DST).
    const o1 = tzOffset(tz, wall);
    if (o1 !== undefined) { const o2 = tzOffset(tz, wall - o1) ?? o1; return { t: localStr(new Date(wall - o2)), allDay: false }; }
  }
  return { t: `${y}-${mo}-${d}T${h}:${mi}`, allDay: false }; // floating: already local
}

/** "PT1H30M", "P1D", "-PT15M" → minutes. */
export function durationMin(v: string): number {
  const m = v.match(/^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!m) return 0;
  const n = (+(m[2] ?? 0)) * 10080 + (+(m[3] ?? 0)) * 1440 + (+(m[4] ?? 0)) * 60 + (+(m[5] ?? 0)) + Math.round(+(m[6] ?? 0) / 60);
  return m[1] === '-' ? -n : n;
}

/** Shift a local "YYYY-MM-DDTHH:MM" by minutes (calendar arithmetic, no DST surprises). */
export function shift(t: string, minutes: number): string {
  if (t.length === 10) return addDaysIso(t, Math.round(minutes / 1440));
  const d = new Date(t + ':00Z'); d.setUTCMinutes(d.getUTCMinutes() + minutes);
  return d.toISOString().slice(0, 16);
}
const minutesBetween = (a: string, b: string) => Math.round((Date.parse((b.length === 10 ? b + 'T00:00' : b) + ':00Z') - Date.parse((a.length === 10 ? a + 'T00:00' : a) + ':00Z')) / 60000);

interface Prop { name: string; params: Record<string, string>; value: string }
const unescape = (s: string) => s.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();

function parseLine(line: string): Prop | undefined {
  // NAME;PARAM=a;PARAM2="b:c":value  (colons inside quotes belong to the param)
  let i = 0; let q = false;
  for (; i < line.length; i++) { const c = line[i]; if (c === '"') q = !q; else if (c === ':' && !q) break; }
  if (i >= line.length) return undefined;
  const [name, ...ps] = line.slice(0, i).split(';');
  const params: Record<string, string> = {};
  for (const p of ps) { const k = p.indexOf('='); if (k > 0) params[p.slice(0, k).toUpperCase()] = p.slice(k + 1); }
  return { name: name.toUpperCase(), params, value: line.slice(i + 1) };
}

const WD = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const dow = (date: string) => new Date(date.slice(0, 10) + 'T00:00:00Z').getUTCDay();

/**
 * Occurrence starts of a recurring event within [from, to] (dates), local strings.
 * Supports FREQ DAILY/WEEKLY/MONTHLY/YEARLY with INTERVAL, BYDAY (weekly), COUNT, UNTIL.
 */
export function expandRrule(start: string, rrule: string, from: string, to: string, exdates: Set<string>): string[] {
  const r = Object.fromEntries(rrule.split(';').map((p) => p.split('=') as [string, string]));
  const freq = r.FREQ; const interval = Math.max(1, +(r.INTERVAL ?? 1));
  const count = r.COUNT ? +r.COUNT : Infinity;
  const until = r.UNTIL ? (icsTime(r.UNTIL, {})?.t ?? '9999') : '9999';
  const untilCmp = until.length === 10 ? until + 'T23:59' : until;
  const time = start.length > 10 ? start.slice(10) : '';
  const out: string[] = [];
  let n = 0;
  const emit = (date: string) => {
    const t = date + time;
    if (t < start || (time ? t : t + 'T00:00') > untilCmp) return false;
    n++;
    if (n > count) return true;
    if (date >= from && date <= to && !exdates.has(t)) out.push(t);
    return false;
  };
  const d0 = start.slice(0, 10);
  // Without COUNT, jump close to the window instead of walking from a start years ago.
  const period = freq === 'DAILY' ? interval : freq === 'WEEKLY' ? 7 * interval : freq === 'MONTHLY' ? 31 * interval : 366 * interval;
  const gap = Math.floor((Date.parse(from) - Date.parse(d0)) / DAY);
  const k0 = count === Infinity && gap > period ? Math.max(0, Math.floor(gap / period) - 2) : 0;
  for (let k = k0; k < k0 + 3000; k++) {
    let dates: string[];
    if (freq === 'DAILY') dates = [addDaysIso(d0, k * interval)];
    else if (freq === 'WEEKLY') {
      const monday = addDaysIso(d0, -((dow(d0) + 6) % 7) + k * 7 * interval);
      const days = r.BYDAY ? r.BYDAY.split(',').map((x) => WD.indexOf(x.slice(-2))).filter((x) => x >= 0) : [dow(d0)];
      dates = days.map((x) => addDaysIso(monday, (x + 6) % 7)).sort();
    } else if (freq === 'MONTHLY' || freq === 'YEARLY') {
      const [y, m, d] = d0.split('-').map(Number);
      const months = freq === 'MONTHLY' ? m - 1 + k * interval : m - 1 + 12 * k * interval;
      const dt = new Date(Date.UTC(y, months, d));
      dates = dt.getUTCDate() === d ? [dt.toISOString().slice(0, 10)] : []; // skip months without that day
    } else return out;
    for (const date of dates) if (emit(date)) return out;
    if (dates.length && dates[0] > to) break;
  }
  return out;
}

/** Parse an .ics calendar; recurring events are expanded within [from, to]. */
export function parseIcs(text: string, from: string, to: string): AgendaEvent[] {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n'); // unfold
  type Raw = { props: Prop[] };
  const raws: Raw[] = []; let cur: Raw | null = null; let depth = 0;
  for (const l of lines) {
    if (l === 'BEGIN:VEVENT') { cur = { props: [] }; depth = 0; continue; }
    if (!cur) continue;
    if (l.startsWith('BEGIN:')) { depth++; continue; } // VALARM inside an event
    if (l.startsWith('END:')) { if (depth > 0) { depth--; continue; } if (l === 'END:VEVENT') { raws.push(cur); cur = null; } continue; }
    if (depth === 0) { const p = parseLine(l); if (p) cur.props.push(p); }
  }
  const out: AgendaEvent[] = [];
  const overrides = new Map<string, Set<string>>(); // UID → replaced occurrence starts
  const parsed = raws.map((r) => {
    const get = (n: string) => r.props.find((p) => p.name === n);
    const s = get('DTSTART'); if (!s) return undefined;
    const st = icsTime(s.value, s.params); if (!st) return undefined;
    const e = get('DTEND'); const dur = get('DURATION');
    let end = e ? icsTime(e.value, e.params)?.t : undefined;
    if (!end) end = dur ? shift(st.t, durationMin(dur.value)) : st.allDay ? addDaysIso(st.t, 1) : st.t;
    const uid = get('UID')?.value ?? `${st.t}-${out.length}`;
    const rid = get('RECURRENCE-ID');
    if (rid) { const t = icsTime(rid.value, rid.params)?.t; if (t) { if (!overrides.has(uid)) overrides.set(uid, new Set()); overrides.get(uid)!.add(t); } }
    const ex = new Set(r.props.filter((p) => p.name === 'EXDATE').flatMap((p) => p.value.split(',').map((v) => icsTime(v, p.params)?.t).filter((t): t is string => !!t)));
    return {
      uid, rid: !!rid, start: st.t, end, allDay: st.allDay, ex,
      cancelled: get('STATUS')?.value.toUpperCase() === 'CANCELLED',
      busy: get('TRANSP')?.value.toUpperCase() !== 'TRANSPARENT',
      title: unescape(get('SUMMARY')?.value ?? 'Afspraak'), rrule: get('RRULE')?.value,
    };
  });
  for (const p of parsed) {
    if (!p || p.cancelled) continue;
    const len = minutesBetween(p.start, p.end);
    const starts = p.rrule && !p.rid
      ? expandRrule(p.start, p.rrule, addDaysIso(from, -Math.ceil(len / 1440)), to, new Set([...p.ex, ...(overrides.get(p.uid) ?? [])]))
      : [p.start];
    for (const st of starts) {
      const en = p.rrule && !p.rid ? shift(st, len) : p.end;
      if (en.slice(0, 10) < from || st.slice(0, 10) > to) continue;
      out.push({ id: `${p.uid}|${st}`, start: st, end: en, allDay: p.allDay, busy: p.busy, title: p.title });
    }
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

/** Does an all-day event block training? The person's choice wins, else: blocks when busy. */
export const blocks = (e: AgendaEvent, a: Pick<Agenda, 'blockAllDay'>) => a.blockAllDay[e.id] ?? e.busy;

/** Events touching a date (all-day ones included). */
export function eventsOn(date: string, events: AgendaEvent[]): AgendaEvent[] {
  const next = addDaysIso(date, 1);
  return events.filter((e) => (e.allDay ? e.start <= date && date < e.end
    : e.start < next + 'T00:00' && (e.end > date + 'T00:00' || e.start === e.end && e.start.slice(0, 10) === date)));
}

/** Free blocks within the training window on a date. */
export function freeSlots(date: string, a: Pick<Agenda, 'events' | 'window' | 'blockAllDay'>): Slot[] {
  const w0 = toMin(a.window.from); const w1 = toMin(a.window.to);
  const evs = eventsOn(date, a.events);
  if (evs.some((e) => e.allDay && blocks(e, a))) return [];
  const busy = evs.filter((e) => !e.allDay && e.busy).map((e) => ({
    from: e.start.slice(0, 10) < date ? 0 : toMin(e.start.slice(11)),
    to: e.end.slice(0, 10) > date ? 1440 : toMin(e.end.slice(11)),
  })).sort((x, y) => x.from - y.from);
  const free: Slot[] = []; let t = w0;
  for (const b of busy) {
    if (b.to <= t) continue;
    if (b.from > t) free.push({ from: t, to: Math.min(b.from, w1) });
    t = Math.max(t, b.to);
    if (t >= w1) break;
  }
  if (t < w1) free.push({ from: t, to: w1 });
  return free.filter((s) => s.to - s.from >= 10);
}

/** The largest free block (minutes) on a date. */
export const dayCapacity = (date: string, a: Pick<Agenda, 'events' | 'window' | 'blockAllDay'>) => Math.max(0, ...freeSlots(date, a).map((s) => s.to - s.from));

/** How busy a day is in the training window: 0 (free) to 1 (no time). */
export function busyShare(date: string, a: Pick<Agenda, 'events' | 'window' | 'blockAllDay'>): number {
  const total = toMin(a.window.to) - toMin(a.window.from);
  const free = freeSlots(date, a).reduce((t, s) => t + s.to - s.from, 0);
  return total > 0 ? Math.max(0, Math.min(1, 1 - free / total)) : 0;
}

/** Trainings (with a suggested time) → an .ics file for the person's own calendar. */
export function toIcs(items: { date: string; from: number; to: number; title: string; note: string; uid: string }[], stamp: string): string {
  const t = (date: string, m: number) => `${date.replace(/-/g, '')}T${pad(Math.floor(m / 60))}${pad(m % 60)}00`;
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\n/g, '\\n');
  const fold = (l: string) => (l.length <= 74 ? l : l.match(/.{1,74}/g)!.join('\r\n '));
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Running Coach//NL', 'CALSCALE:GREGORIAN',
    ...items.flatMap((x) => ['BEGIN:VEVENT', `UID:${x.uid}@running-coach`, `DTSTAMP:${stamp}`, `DTSTART:${t(x.date, x.from)}`, `DTEND:${t(x.date, x.to)}`, fold(`SUMMARY:${esc(x.title)}`), fold(`DESCRIPTION:${esc(x.note)}`), 'END:VEVENT']),
    'END:VCALENDAR'].join('\r\n') + '\r\n';
}

/**
 * Minimal ZIP reader for Google Calendar's export (a .zip of .ics files): reads the central
 * directory and inflates entries with the platform's DecompressionStream ('deflate-raw').
 */
export async function unzipIcs(buf: ArrayBuffer): Promise<string[]> {
  const v = new DataView(buf); const bytes = new Uint8Array(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('geen zip');
  const n = v.getUint16(eocd + 10, true); let p = v.getUint32(eocd + 16, true);
  const out: string[] = [];
  for (let k = 0; k < n; k++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true); const csize = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true); const extraLen = v.getUint16(p + 30, true); const commLen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commLen;
    if (!name.toLowerCase().endsWith('.ics')) continue;
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const data = bytes.slice(start, start + csize);
    if (method === 0) out.push(new TextDecoder().decode(data));
    else if (method === 8) {
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      out.push(await new Response(stream).text());
    }
  }
  return out;
}

/** Replace the events of one source, keep the others (e.g. Google + an imported work .ics). */
export function mergeSource(a: Agenda | undefined, src: NonNullable<AgendaEvent['src']>, events: AgendaEvent[], today: string): Agenda {
  const keep = (a?.events ?? []).filter((e) => (e.src ?? (a?.source === 'url' ? 'url' : 'file')) !== src);
  return {
    events: [...keep, ...events.map((e) => ({ ...e, src }))].sort((x, y) => x.start.localeCompare(y.start)),
    window: a?.window ?? DEFAULT_WINDOW, blockAllDay: a?.blockAllDay ?? {}, auto: a?.auto ?? true, prefer: a?.prefer,
    source: src, url: a?.url, links: a?.links, linksAt: a?.linksAt, importedAt: today,
    linked: { ...(a?.linked ?? {}), ...(src === 'google' || src === 'outlook' || src === 'iphone' ? { [src]: today } : {}) },
  };
}
