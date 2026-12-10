import * as DocumentPicker from 'expo-document-picker';
import { AgendaEvent, parseIcs, unzipIcs } from '../domain/agenda';

export interface AgendaPick { events: AgendaEvent[]; files: number; error?: string; cancelled?: boolean }

const range = (today: string, raceDate: string) => {
  const end = new Date(Math.max(Date.parse(raceDate), Date.parse(today) + 120 * 86400000)).toISOString().slice(0, 10);
  return [new Date(Date.parse(today) - 7 * 86400000).toISOString().slice(0, 10), end] as const;
};

/** Read .ics files (or Google's .zip export) chosen by the person. */
export async function pickAgendaFiles(today: string, raceDate: string): Promise<AgendaPick> {
  const res = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true, type: '*/*', base64: false });
  if (res.canceled) return { events: [], files: 0, cancelled: true };
  const [from, to] = range(today, raceDate);
  const events: AgendaEvent[] = [];
  for (const a of res.assets) {
    try {
      const data = a.file ? await a.file.arrayBuffer() : await (await fetch(a.uri)).arrayBuffer();
      const isZip = (a.name ?? '').toLowerCase().endsWith('.zip') || new Uint8Array(data.slice(0, 2)).join(',') === '80,75';
      const texts = isZip ? await unzipIcs(data) : [new TextDecoder('utf-8').decode(data)];
      for (const t of texts) if (t.includes('BEGIN:VCALENDAR')) events.push(...parseIcs(t, from, to));
    } catch {
      return { events: [], files: res.assets.length, error: `${a.name}: kon dit bestand niet lezen. Gebruik een .ics- of .zip-export van je agenda.` };
    }
  }
  return { events, files: res.assets.length, error: events.length ? undefined : 'Geen afspraken gevonden in de komende periode.' };
}

/** Fetch an iCal link (e.g. Google's secret address). Many calendars block this in a browser (CORS). */
export async function fetchAgendaUrl(url: string, today: string, raceDate: string): Promise<AgendaPick> {
  const clean = url.trim().replace(/^webcal:\/\//i, 'https://');
  if (!/^https:\/\//i.test(clean)) return { events: [], files: 0, error: 'Plak een link die begint met https:// of webcal://.' };
  const [from, to] = range(today, raceDate);
  try {
    const r = await fetch(clean);
    if (!r.ok) return { events: [], files: 0, error: `De agenda antwoordde met fout ${r.status}. Controleer de link.` };
    const t = await r.text();
    if (!t.includes('BEGIN:VCALENDAR')) return { events: [], files: 0, error: 'Dit is geen iCal-agenda (.ics).' };
    return { events: parseIcs(t, from, to), files: 1 };
  } catch {
    return { events: [], files: 0, error: 'Je agenda laat het rechtstreeks ophalen vanuit een browser niet toe. Gebruik dan een exportbestand (.ics of .zip).' };
  }
}
