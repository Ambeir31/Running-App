import { Activity } from './activities';

/** Calendar day in the device's own time zone (a run at 00:30 belongs to that day, not the UTC day before). */
const localDay = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/**
 * Readers for what Garmin Connect lets you export:
 * - CSV: Activities list → "Export CSV" (many runs at once; headers depend on the language).
 * - GPX: one activity ("Export to GPX"), with heart rate in Garmin's TrackPointExtension.
 * - FIT: the original file of one activity (the session summary is read).
 * Only runs are kept (running, trail, treadmill); walks, rides etc. are ignored.
 */

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

const RUN = /(run|hardlop|loopband|trail|course a pied|laufen|lauf|treadmill|jogg|corsa|carrera)/;
const NOT_RUN = /(walk|wandel|hike|fiets|cycl|bike|velo|rad|swim|zwem|marche)/;
export const isRunType = (t: string) => { const n = norm(t); return RUN.test(n) && !NOT_RUN.test(n); };
const isTrail = (t: string) => norm(t).includes('trail');

/** Split CSV lines with quotes; the delimiter (`,` or `;`) is guessed from the header. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^﻿/, '');
  const nl = clean.indexOf('\n');
  const head = nl < 0 ? clean : clean.slice(0, nl);
  const sep = (head.match(/;/g)?.length ?? 0) > (head.match(/,/g)?.length ?? 0) ? ';' : head.includes('\t') && !head.includes(',') ? '\t' : ',';
  const rows: string[][] = [];
  let row: string[] = []; let cell = ''; let q = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (q) {
      if (c === '"' && clean[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

/** "10.02", "10,02", "1,234.5", "1.234,5", "--" → number. */
export function parseNum(s: string | undefined): number | undefined {
  if (!s) return undefined;
  let t = s.trim().replace(/\s/g, '');
  if (!t || t === '--') return undefined;
  if (t.includes(',') && t.includes('.')) t = t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (t.includes(',')) t = /^\d{1,3}(,\d{3})+$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
  const n = parseFloat(t.replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : undefined;
}

/** "1:02:03", "45:12", "00:45:12.3" → minutes. */
export function parseDuration(s: string | undefined): number | undefined {
  if (!s) return undefined;
  const parts = s.trim().split(':').map((x) => parseFloat(x.replace(',', '.')));
  if (!parts.length || parts.some((x) => !Number.isFinite(x))) return undefined;
  const [h, m, sec] = parts.length === 3 ? parts : parts.length === 2 ? [0, parts[0], parts[1]] : [0, parts[0], 0];
  return h * 60 + m + sec / 60;
}

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, mrt: 3, maa: 3, apr: 4, avr: 4, may: 5, mei: 5, mai: 5, jun: 6, jui: 6, jul: 7, aug: 8, aou: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, dez: 12 };
const pad = (n: number) => String(n).padStart(2, '0');

/** ISO, "2/12/2026", "02-12-2026", "Dec 2, 2026", "2 dec. 2026" → YYYY-MM-DD. */
export function parseDate(s: string | undefined): string | undefined {
  if (!s) return undefined;
  const t = s.trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (m) {
    // Garmin uses the US order (M/D/Y) with slashes in English; day-first otherwise.
    const us = t.includes('/') && +m[1] <= 12 && +m[2] > 12;
    const [d, mo] = us ? [+m[2], +m[1]] : [+m[1], +m[2]];
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return `${m[3]}-${pad(mo)}-${pad(d)}`;
  }
  const n = norm(t);
  m = n.match(/^([a-z]{3})[a-z]* (\d{1,2}) (\d{4})/) ?? null;
  if (m && MONTHS[m[1]]) return `${m[3]}-${pad(MONTHS[m[1]])}-${pad(+m[2])}`;
  m = n.match(/(\d{1,2}) ([a-z]{3})[a-z]* (\d{4})/);
  if (m && MONTHS[m[2]]) return `${m[3]}-${pad(MONTHS[m[2]])}-${pad(+m[1])}`;
  return undefined;
}

type Col = 'type' | 'date' | 'dist' | 'time' | 'avghr' | 'maxhr';
/** Header names in the languages Garmin Connect exports (English, Dutch, French, German). */
function columnOf(h: string): Col | undefined {
  const n = norm(h);
  if (/^(activity type|activiteittype|activiteitstype|type d activite|aktivitatstyp|type)$/.test(n)) return 'type';
  if (/^(date|datum|start time|starttijd)$/.test(n)) return 'date';
  if (/^(distance|afstand|distanz)$/.test(n)) return 'dist';
  if (/^(time|tijd|duur|duree|temps|zeit|elapsed time|moving time|bewegingstijd)$/.test(n)) return 'time';
  if (/(avg hr|average heart rate|gem hs|gemiddelde hartslag|gem hartslag|fc moy|frequence cardiaque moyenne|o herzfrequenz|durchschnittliche herzfrequenz)/.test(n) || n === 'avg hr') return 'avghr';
  if (/(max hr|maximum heart rate|max hs|maximale hartslag|max hartslag|fc max|maximale herzfrequenz)/.test(n)) return 'maxhr';
  return undefined;
}

export interface ImportResult { activities: Activity[]; skipped: number; error?: string }

/** Garmin Connect activities CSV → runs. Distances are taken as km (a "mi" header converts miles). */
export function parseGarminCsv(text: string): ImportResult {
  const rows = parseCsv(text);
  if (rows.length < 2) return { activities: [], skipped: 0, error: 'Het bestand bevat geen activiteiten.' };
  const header = rows[0];
  const idx: Partial<Record<Col, number>> = {};
  header.forEach((h, i) => { const c = columnOf(h); if (c && idx[c] === undefined) idx[c] = i; });
  if (idx.date === undefined || idx.dist === undefined || idx.time === undefined) {
    return { activities: [], skipped: rows.length - 1, error: 'Dit lijkt geen Garmin-activiteitenexport: kolommen voor datum, afstand en tijd ontbreken.' };
  }
  const miles = /\bmi\b|mile/.test(norm(header[idx.dist]));
  const out: Activity[] = []; let skipped = 0;
  for (const r of rows.slice(1)) {
    const type = idx.type !== undefined ? r[idx.type] ?? '' : 'run';
    const date = parseDate(r[idx.date]);
    let km = parseNum(r[idx.dist]);
    const minutes = parseDuration(r[idx.time]);
    if (!date || !km || !minutes || (idx.type !== undefined && !isRunType(type))) { skipped++; continue; }
    if (miles) km *= 1.609344;
    // A distance in metres (e.g. 10020) for a run of under 3 hours is clearly not km.
    if (km > 300 && minutes < 600) km /= 1000;
    const avg = parseNum(idx.avghr !== undefined ? r[idx.avghr] : undefined);
    const max = parseNum(idx.maxhr !== undefined ? r[idx.maxhr] : undefined);
    out.push({ date, km: Math.round(km * 100) / 100, minutes: Math.round(minutes * 10) / 10, avgHr: avg && avg > 40 ? Math.round(avg) : undefined, maxHr: max && max > 40 ? Math.round(max) : undefined, trail: isTrail(type), source: 'csv' });
  }
  return { activities: out, skipped, error: out.length ? undefined : 'Geen loopactiviteiten gevonden in dit bestand.' };
}

const R = 6371000;
const rad = (d: number) => (d * Math.PI) / 180;
const hav = (a: [number, number], b: [number, number]) => {
  const dLat = rad(b[0] - a[0]); const dLon = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

/** One GPX activity → a run (distance from the track, time from first to last point, heart rate if present). */
export function parseGpx(text: string): ImportResult {
  const type = text.match(/<type>([^<]*)<\/type>/)?.[1] ?? '';
  if (type && !isRunType(type)) return { activities: [], skipped: 1, error: 'Dit is geen loopactiviteit.' };
  const pts = [...text.matchAll(/<trkpt\b([^>]*)>([\s\S]*?)<\/trkpt>/g)];
  let dist = 0; let prev: [number, number] | undefined; let t0: number | undefined; let t1: number | undefined;
  let hrSum = 0; let hrN = 0; let hrMax = 0;
  for (const p of pts) {
    const lat = parseFloat(p[1].match(/lat="([^"]+)"/)?.[1] ?? ''); const lon = parseFloat(p[1].match(/lon="([^"]+)"/)?.[1] ?? '');
    if (Number.isFinite(lat) && Number.isFinite(lon)) { const c: [number, number] = [lat, lon]; if (prev) dist += hav(prev, c); prev = c; }
    const time = p[2].match(/<time>([^<]+)<\/time>/)?.[1];
    if (time) { const ms = Date.parse(time); if (Number.isFinite(ms)) { t0 ??= ms; t1 = ms; } }
    const hr = parseFloat(p[2].match(/<(?:\w+:)?hr>(\d+)<\/(?:\w+:)?hr>/)?.[1] ?? '');
    if (hr > 30) { hrSum += hr; hrN++; hrMax = Math.max(hrMax, hr); }
  }
  if (!pts.length || t0 === undefined || t1 === undefined || t1 <= t0 || dist < 300) return { activities: [], skipped: 1, error: 'Geen bruikbaar spoor (punten met tijd) in dit GPX-bestand.' };
  const date = localDay(t0);
  return { activities: [{ date, km: Math.round(dist / 10) / 100, minutes: Math.round((t1 - t0) / 6000) / 10, avgHr: hrN ? Math.round(hrSum / hrN) : undefined, maxHr: hrN ? hrMax : undefined, trail: isTrail(type), source: 'gpx' }], skipped: 0 };
}

/**
 * Minimal FIT reader: walks the records and reads the session message (global 18):
 * start_time (2), sport (5), total_timer_time (8, s × 1000), total_distance (9, m × 100),
 * avg_heart_rate (16), max_heart_rate (17). Sport 1 = running.
 */
export function parseFit(buf: ArrayBuffer): ImportResult {
  const v = new DataView(buf);
  const fail = (error: string): ImportResult => ({ activities: [], skipped: 1, error });
  if (buf.byteLength < 14) return fail('Leeg of onvolledig FIT-bestand.');
  const hsize = v.getUint8(0);
  if (String.fromCharCode(v.getUint8(8), v.getUint8(9), v.getUint8(10), v.getUint8(11)) !== '.FIT') return fail('Dit is geen FIT-bestand.');
  const end = Math.min(buf.byteLength, hsize + v.getUint32(4, true));
  type Def = { global: number; little: boolean; fields: { num: number; size: number; base: number }[]; devSize: number };
  const defs: Record<number, Def> = {};
  const out: Activity[] = []; let skipped = 0;
  let p = hsize;
  const read = (off: number, size: number, base: number, little: boolean): number | undefined => {
    const t = base & 0x1f;
    if (size === 1) { const x = v.getUint8(off); return x === 0xff ? undefined : t === 1 ? v.getInt8(off) : x; }
    if (size === 2) { const x = v.getUint16(off, little); return x === 0xffff ? undefined : x; }
    if (size === 4) { const x = v.getUint32(off, little); return x === 0xffffffff ? undefined : x; }
    return undefined;
  };
  try {
    while (p < end) {
      const h = v.getUint8(p++);
      if (h & 0x80) { // compressed timestamp header: data message of local type (h >> 5) & 3
        const d = defs[(h >> 5) & 0x03]; if (!d) return fail('FIT-bestand niet leesbaar.');
        p += d.fields.reduce((t, f) => t + f.size, 0) + d.devSize; continue;
      }
      const local = h & 0x0f;
      if (h & 0x40) { // definition
        const little = v.getUint8(p + 1) === 0;
        const global = v.getUint16(p + 2, little);
        const n = v.getUint8(p + 4); p += 5;
        const fields = []; for (let i = 0; i < n; i++, p += 3) fields.push({ num: v.getUint8(p), size: v.getUint8(p + 1), base: v.getUint8(p + 2) });
        let devSize = 0;
        if (h & 0x20) { const dn = v.getUint8(p++); for (let i = 0; i < dn; i++, p += 3) devSize += v.getUint8(p + 1); }
        defs[local] = { global, little, fields, devSize };
      } else {
        const d = defs[local]; if (!d) return fail('FIT-bestand niet leesbaar.');
        if (d.global === 18) {
          const f: Record<number, number | undefined> = {};
          let o = p; for (const x of d.fields) { f[x.num] = read(o, x.size, x.base, d.little); o += x.size; }
          const sport = f[5];
          const secs = (f[8] ?? f[7] ?? 0) / 1000; const m = (f[9] ?? 0) / 100;
          if ((sport === undefined || sport === 1) && secs > 60 && m > 300 && f[2] !== undefined) {
            // FIT time counts from 1989-12-31T00:00:00Z.
            const date = localDay((f[2] + 631065600) * 1000);
            out.push({ date, km: Math.round(m / 10) / 100, minutes: Math.round(secs / 6) / 10, avgHr: f[16], maxHr: f[17], trail: f[6] === 15, source: 'fit' });
          } else skipped++;
        }
        p += d.fields.reduce((t, x) => t + x.size, 0) + d.devSize;
      }
    }
  } catch { if (!out.length) return fail('FIT-bestand niet leesbaar.'); }
  return { activities: out, skipped, error: out.length ? undefined : 'Geen loopactiviteit in dit FIT-bestand.' };
}

/** Pick the reader by file name / content. */
export function parseActivityFile(name: string, data: ArrayBuffer): ImportResult {
  const lower = name.toLowerCase();
  if (lower.endsWith('.fit')) return parseFit(data);
  const text = new TextDecoder('utf-8').decode(data);
  if (lower.endsWith('.gpx') || text.trimStart().startsWith('<?xml') || text.includes('<gpx')) return parseGpx(text);
  if (lower.endsWith('.csv') || lower.endsWith('.txt') || text.includes(',') || text.includes(';')) return parseGarminCsv(text);
  return { activities: [], skipped: 1, error: 'Onbekend bestandstype. Gebruik CSV, GPX of FIT uit Garmin Connect.' };
}
