import { AgendaEvent } from '../domain/agenda';

/**
 * Google Calendar, straight from the browser: Google Identity Services gives a short-lived token
 * (read-only calendar scope) in a popup; the Calendar API allows browser calls (CORS).
 */
const SCOPE = 'https://www.googleapis.com/auth/calendar.readonly';
const API = 'https://www.googleapis.com/calendar/v3';

type TokenResponse = { access_token?: string; expires_in?: number; error?: string };
type Gis = { accounts: { oauth2: { initTokenClient: (c: { client_id: string; scope: string; prompt?: string; callback: (r: TokenResponse) => void; error_callback?: (e: { type: string }) => void }) => { requestAccessToken: (o?: { prompt?: string }) => void } } } };

let loading: Promise<Gis> | null = null;
export function loadGis(): Promise<Gis> {
  const w = window as unknown as { google?: Gis };
  if (w.google?.accounts?.oauth2) return Promise.resolve(w.google);
  loading ??= new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => (w.google ? ok(w.google) : fail(new Error('gis')));
    s.onerror = () => { loading = null; fail(new Error('gis')); };
    document.head.appendChild(s);
  });
  return loading;
}

/** Ask for a token. Must start from a tap (the browser only allows the popup then). */
export async function googleToken(clientId: string, again = false): Promise<string> {
  const gis = await loadGis();
  return new Promise((ok, fail) => {
    const c = gis.accounts.oauth2.initTokenClient({
      client_id: clientId, scope: SCOPE,
      callback: (r) => (r.access_token ? ok(r.access_token) : fail(new Error(r.error ?? 'denied'))),
      error_callback: (e) => fail(new Error(e.type === 'popup_closed' ? 'closed' : e.type)),
    });
    c.requestAccessToken({ prompt: again ? '' : 'consent' });
  });
}

interface GEvent { id: string; status?: string; summary?: string; transparency?: string; start?: { dateTime?: string; date?: string }; end?: { dateTime?: string; date?: string } }
const pad = (n: number) => String(n).padStart(2, '0');
const local = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };

/** Google event → AgendaEvent (local time); cancelled or empty ones are skipped. */
export function fromGoogle(e: GEvent, cal: string): AgendaEvent | undefined {
  if (e.status === 'cancelled' || !e.start || !e.end) return undefined;
  const allDay = !!e.start.date;
  const start = allDay ? e.start.date! : e.start.dateTime ? local(e.start.dateTime) : undefined;
  const end = allDay ? e.end.date! : e.end.dateTime ? local(e.end.dateTime) : undefined;
  if (!start || !end) return undefined;
  return { id: `g:${cal}:${e.id}`, start, end, allDay, busy: e.transparency !== 'transparent', title: e.summary?.trim() || 'Afspraak', src: 'google' };
}

/** All visible calendars, events between two dates (recurring ones expanded by Google). */
export async function fetchGoogleEvents(token: string, from: string, to: string, f: typeof fetch = fetch): Promise<{ events: AgendaEvent[]; calendars: number }> {
  const h = { Authorization: `Bearer ${token}` };
  const get = async (url: string) => {
    const r = await f(url, { headers: h });
    if (r.status === 401) throw new Error('relink');
    if (!r.ok) throw new Error(`http ${r.status}`);
    return r.json();
  };
  const list = await get(`${API}/users/me/calendarList?minAccessRole=reader`) as { items: { id: string; selected?: boolean; hidden?: boolean }[] };
  const cals = list.items.filter((c) => c.selected !== false && !c.hidden);
  const events: AgendaEvent[] = [];
  for (const c of cals) {
    let page: string | undefined;
    do {
      const q = new URLSearchParams({ singleEvents: 'true', orderBy: 'startTime', maxResults: '2500', timeMin: new Date(from + 'T00:00:00').toISOString(), timeMax: new Date(to + 'T23:59:59').toISOString() });
      if (page) q.set('pageToken', page);
      const r = await get(`${API}/calendars/${encodeURIComponent(c.id)}/events?${q}`) as { items: GEvent[]; nextPageToken?: string };
      events.push(...r.items.map((e) => fromGoogle(e, c.id)).filter((e): e is AgendaEvent => !!e));
      page = r.nextPageToken;
    } while (page);
  }
  return { events, calendars: cals.length };
}
