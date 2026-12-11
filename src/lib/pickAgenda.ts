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

/** Kind of calendar a link belongs to, for labels. */
export function linkLabel(url: string): string {
  const h = (/^(?:webcal|https?):\/\/([^/]+)/i.exec(url.trim())?.[1] ?? '').toLowerCase();
  return h.endsWith('icloud.com') ? 'iCloud-agenda (iPhone)' : h === 'calendar.google.com' ? 'Google Agenda' : h.startsWith('outlook.') ? 'Outlook' : h || 'Agenda';
}
export const isIcloud = (url: string) => /^(?:webcal|https?):\/\/[^/]*icloud\.com\//i.test(url.trim());
export const cleanLink = (url: string) => url.trim().replace(/^webcal:\/\//i, 'https://');

/**
 * Fetch an iCal link. With a bridge (our Cloudflare Worker) the link is read there, because iCloud and
 * most calendars do not let a browser read them (CORS); without one the browser tries itself.
 */
export async function fetchAgendaUrl(url: string, today: string, raceDate: string, bridge = '', f: typeof fetch = fetch): Promise<AgendaPick> {
  const clean = cleanLink(url);
  if (!/^https:\/\//i.test(clean)) return { events: [], files: 0, error: 'Plak een link die begint met https:// of webcal://.' };
  const [from, to] = range(today, raceDate);
  try {
    const r = await f(bridge ? `${bridge}/ics?url=${encodeURIComponent(clean)}` : clean);
    if (!r.ok) {
      const why = r.status === 400 ? 'Deze link kan de app niet lezen. Gebruik een link van iCloud, Google of Outlook.'
        : r.status === 404 ? 'Deze agenda is niet (meer) gedeeld. Zet “Openbare agenda” opnieuw aan en kopieer de nieuwe link.'
        : r.status === 422 ? 'Dit is geen agenda-link (.ics).' : `De agenda antwoordde met fout ${r.status}. Probeer later opnieuw.`;
      return { events: [], files: 0, error: why };
    }
    const t = await r.text();
    if (!t.includes('BEGIN:VCALENDAR')) return { events: [], files: 0, error: 'Dit is geen iCal-agenda (.ics).' };
    return { events: parseIcs(t, from, to), files: 1 };
  } catch {
    return { events: [], files: 0, error: bridge ? 'Kon de agenda nu niet ophalen. Controleer je internet en probeer opnieuw.' : 'Je agenda laat het rechtstreeks ophalen vanuit een browser niet toe. Gebruik dan een exportbestand (.ics of .zip).' };
  }
}

/** Read every saved link. Only when all succeed are the old link events replaced (so a hiccup never empties your agenda). */
export async function readAgendaLinks(links: string[], today: string, raceDate: string, bridge = '', f: typeof fetch = fetch): Promise<{ events: AgendaEvent[]; errors: string[] }> {
  const res = await Promise.all(links.map((l) => fetchAgendaUrl(l, today, raceDate, bridge, f)));
  const errors = res.flatMap((r, i) => (r.error ? [`${linkLabel(links[i])}: ${r.error}`] : []));
  const seen = new Set<string>();
  const events = res.flatMap((r) => r.events).filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)));
  return { events, errors };
}
