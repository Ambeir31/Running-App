import { AgendaEvent } from '../domain/agenda';
import { callbackUrl, randomId } from './config';

/**
 * Outlook / Microsoft 365 calendar via Microsoft Graph. Sign-in with the authorization-code flow
 * + PKCE for single-page apps (no secret): redirect to Microsoft, back to /koppeling, swap the
 * code for a token in the browser. Read-only (Calendars.Read).
 */
const AUTH = 'https://login.microsoftonline.com/common/oauth2/v2.0';
const SCOPE = 'openid offline_access Calendars.Read';
const PENDING = 'running-app/ms-pkce';

const b64url = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function outlookLoginUrl(clientId: string): Promise<string> {
  const verifier = randomId(64); const state = randomId(24);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  localStorage.setItem(PENDING, JSON.stringify({ verifier, state }));
  const q = new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: callbackUrl(), response_mode: 'query', scope: SCOPE, state, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account' });
  return `${AUTH}/authorize?${q}`;
}

/** Back from Microsoft: check the state and swap the code for an access token. */
export async function outlookFinish(clientId: string, search: string, f: typeof fetch = fetch): Promise<{ token?: string; error?: string } | undefined> {
  const p = new URLSearchParams(search);
  if (!p.has('code') && !(p.has('error') && p.has('state'))) return undefined;
  const pending = JSON.parse(localStorage.getItem(PENDING) ?? 'null') as { verifier: string; state: string } | null;
  localStorage.removeItem(PENDING);
  if (!pending || p.get('state') !== pending.state) return { error: 'De koppeling is verlopen of niet door jou gestart. Probeer opnieuw.' };
  if (p.get('error')) return { error: p.get('error') === 'access_denied' ? 'Je hebt de toegang geweigerd.' : 'Microsoft gaf geen toegang.' };
  const r = await f(`${AUTH}/token`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, grant_type: 'authorization_code', code: p.get('code')!, redirect_uri: callbackUrl(), code_verifier: pending.verifier, scope: SCOPE }).toString(),
  });
  if (!r.ok) return { error: 'Inloggen bij Microsoft lukte niet. Controleer de instellingen van de koppeling.' };
  const t = await r.json() as { access_token?: string };
  return t.access_token ? { token: t.access_token } : { error: 'Geen toegang gekregen van Microsoft.' };
}

interface MEvent { id: string; subject?: string; isAllDay?: boolean; isCancelled?: boolean; showAs?: string; start: { dateTime: string }; end: { dateTime: string } }
const pad = (n: number) => String(n).padStart(2, '0');
const local = (utc: string) => { const d = new Date(utc.replace(/\.\d+$/, '') + 'Z'); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };

/** Graph event (times in UTC) → AgendaEvent. All-day events keep their dates. */
export function fromOutlook(e: MEvent): AgendaEvent | undefined {
  if (e.isCancelled) return undefined;
  const allDay = !!e.isAllDay;
  return {
    id: `o:${e.id}`, allDay, busy: (e.showAs ?? 'busy') !== 'free', title: e.subject?.trim() || 'Afspraak', src: 'outlook',
    start: allDay ? e.start.dateTime.slice(0, 10) : local(e.start.dateTime),
    end: allDay ? e.end.dateTime.slice(0, 10) : local(e.end.dateTime),
  };
}

export async function fetchOutlookEvents(token: string, from: string, to: string, f: typeof fetch = fetch): Promise<AgendaEvent[]> {
  const q = new URLSearchParams({ startDateTime: new Date(from + 'T00:00:00').toISOString(), endDateTime: new Date(to + 'T23:59:59').toISOString(), $select: 'subject,start,end,isAllDay,isCancelled,showAs', $top: '500' });
  let url: string | undefined = `https://graph.microsoft.com/v1.0/me/calendarView?${q}`;
  const out: AgendaEvent[] = [];
  while (url) {
    const r = await f(url, { headers: { Authorization: `Bearer ${token}`, Prefer: 'outlook.timezone="UTC"' } });
    if (!r.ok) throw new Error(r.status === 401 ? 'relink' : `http ${r.status}`);
    const j = await r.json() as { value: MEvent[]; '@odata.nextLink'?: string };
    out.push(...j.value.map(fromOutlook).filter((e): e is AgendaEvent => !!e));
    url = j['@odata.nextLink'];
  }
  return out;
}
