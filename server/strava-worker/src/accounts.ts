/**
 * Accounts for the Running Coach web app: one login per person, so their profile (goal, plan, logs,
 * Garmin link) can be found again on every device.
 *   POST /account/register {user, pass}  → {token, user}           (new account)
 *   POST /account/login    {user, pass}  → {token, user}
 *   GET  /account/data     (Bearer)      → {updatedAt, data}        (data: the profile, opaque JSON)
 *   PUT  /account/data     (Bearer) {data, base} → {updatedAt}      409 + server copy when someone else saved after `base`
 *   POST /account/password (Bearer) {pass, next}
 *   POST /account/logout   (Bearer)
 *   POST /account/delete   (Bearer) {pass}  → account and data gone
 * Passwords are stored as PBKDF2-SHA256 (100 000 rounds, own salt); sessions as a hash of the token.
 * Everything lives in Cloudflare KV.
 */
import { KV } from './garmin';

export interface AccountEnv { APP_URL: string; DATA?: KV; GARMIN?: KV }
type Json = (body: unknown, status?: number) => Response;

const ROUNDS = 100_000; // Workers' PBKDF2 limit
const SESSION = 400 * 86400;
const MAX = 1_500_000; // bytes of profile data
const store = (e: AccountEnv) => e.DATA ?? e.GARMIN;
export const accountsReady = (e: AccountEnv) => !!store(e);

const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = (n = 32) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return b64(a); };
const sha = async (s: string) => b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
async function pbkdf2(pass: string, salt: string, rounds = ROUNDS) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: rounds }, key, 256));
}
/** Compare without stopping at the first difference. */
const same = (a: string, b: string) => { let d = a.length ^ b.length; for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) | 0) ^ (b.charCodeAt(i) | 0); return d === 0; };

/** Usernames: lower case, 3-64 of letters, digits and . _ - + @ (an e-mail address works). */
export const cleanUser = (u: unknown) => (typeof u === 'string' && /^[a-z0-9._+@-]{3,64}$/.test(u.trim().toLowerCase()) ? u.trim().toLowerCase() : '');
const okPass = (p: unknown): p is string => typeof p === 'string' && p.length >= 8 && p.length <= 200;

type Acct = { salt: string; hash: string; rounds: number; created: number };

async function session(kv: KV, user: string) {
  const token = random(32);
  await kv.put(`sess:${await sha(token)}`, user, { expirationTtl: SESSION });
  return token;
}
async function whoAmI(kv: KV, req: Request) {
  const m = /^Bearer ([\w-]{40,})$/.exec(req.headers.get('Authorization') ?? '');
  return m ? { user: await kv.get(`sess:${await sha(m[1])}`), tokenHash: await sha(m[1]) } : { user: null, tokenHash: '' };
}
async function checkPass(kv: KV, user: string, pass: string): Promise<'ok' | 'wrong' | 'locked'> {
  const fails = parseInt((await kv.get(`fail:${user}`)) ?? '0', 10) || 0;
  if (fails >= 10) return 'locked';
  const raw = await kv.get(`acct:${user}`);
  const a = raw ? (JSON.parse(raw) as Acct) : undefined;
  // Unknown users cost the same time as known ones, so names cannot be probed by timing.
  const h = await pbkdf2(pass, a?.salt ?? 'no-such-user', a?.rounds ?? ROUNDS);
  if (a && same(h, a.hash)) { if (fails) await kv.delete(`fail:${user}`); return 'ok'; }
  await kv.put(`fail:${user}`, String(fails + 1), { expirationTtl: 900 });
  return 'wrong';
}
const body = async (req: Request) => {
  const t = await req.text();
  if (t.length > MAX + 1000) return undefined;
  try { return JSON.parse(t) as Record<string, unknown>; } catch { return undefined; }
};

export async function handleAccount(req: Request, e: AccountEnv, json: Json): Promise<Response> {
  const kv = store(e);
  if (!kv) return json({ error: 'Accounts zijn nog niet ingesteld op de tussenserver.' }, 503);
  const path = new URL(req.url).pathname.replace(/^\/account/, '');

  if ((path === '/register' || path === '/login') && req.method === 'POST') {
    const b = await body(req);
    const user = cleanUser(b?.user);
    if (!user) return json({ error: 'Kies een gebruikersnaam van 3 tot 64 tekens (letters, cijfers, . _ - @).' }, 400);
    if (!okPass(b?.pass)) return json({ error: 'Je wachtwoord moet minstens 8 tekens hebben.' }, 400);
    if (path === '/register') {
      if (await kv.get(`acct:${user}`)) return json({ error: 'Die gebruikersnaam is al in gebruik.' }, 409);
      const salt = random(16);
      const a: Acct = { salt, hash: await pbkdf2(b!.pass as string, salt), rounds: ROUNDS, created: Date.now() };
      await kv.put(`acct:${user}`, JSON.stringify(a));
      return json({ token: await session(kv, user), user }, 201);
    }
    const r = await checkPass(kv, user, b!.pass as string);
    if (r === 'locked') return json({ error: 'Te veel pogingen. Probeer over 15 minuten opnieuw.' }, 429);
    if (r === 'wrong') return json({ error: 'Gebruikersnaam of wachtwoord klopt niet.' }, 401);
    return json({ token: await session(kv, user), user });
  }

  const { user, tokenHash } = await whoAmI(kv, req);
  if (!user) return json({ error: 'Log opnieuw in.' }, 401);

  if (path === '/data' && req.method === 'GET') {
    const raw = await kv.get(`data:${user}`);
    if (!raw) return json({ updatedAt: 0, data: null });
    return new Response(raw, { headers: json(null).headers });
  }
  if (path === '/data' && req.method === 'PUT') {
    const b = await body(req);
    if (!b || typeof b.data !== 'object' || b.data === null) return json({ error: 'Geen of te grote gegevens.' }, 400);
    const raw = await kv.get(`data:${user}`);
    const cur = raw ? (JSON.parse(raw) as { updatedAt: number; data: unknown }) : undefined;
    const base = typeof b.base === 'number' ? b.base : 0;
    if (cur && cur.updatedAt > base && b.force !== true) return new Response(raw, { status: 409, headers: json(null).headers });
    const updatedAt = Math.max(Date.now(), (cur?.updatedAt ?? 0) + 1);
    const out = JSON.stringify({ updatedAt, data: b.data });
    if (out.length > MAX) return json({ error: 'Je gegevens zijn te groot om te bewaren.' }, 413);
    await kv.put(`data:${user}`, out);
    return json({ updatedAt });
  }
  if (path === '/password' && req.method === 'POST') {
    const b = await body(req);
    if (!okPass(b?.next)) return json({ error: 'Je nieuwe wachtwoord moet minstens 8 tekens hebben.' }, 400);
    const r = await checkPass(kv, user, String(b?.pass ?? ''));
    if (r !== 'ok') return json({ error: r === 'locked' ? 'Te veel pogingen. Probeer later opnieuw.' : 'Je huidige wachtwoord klopt niet.' }, r === 'locked' ? 429 : 401);
    const salt = random(16);
    await kv.put(`acct:${user}`, JSON.stringify({ salt, hash: await pbkdf2(b!.next as string, salt), rounds: ROUNDS, created: Date.now() }));
    return json({ ok: true });
  }
  if (path === '/logout' && req.method === 'POST') { await kv.delete(`sess:${tokenHash}`); return json({ ok: true }); }
  if (path === '/delete' && req.method === 'POST') {
    const b = await body(req);
    const r = await checkPass(kv, user, String(b?.pass ?? ''));
    if (r !== 'ok') return json({ error: 'Je wachtwoord klopt niet.' }, r === 'locked' ? 429 : 401);
    await kv.delete(`data:${user}`); await kv.delete(`acct:${user}`); await kv.delete(`sess:${tokenHash}`);
    return json({ ok: true });
  }
  return json({ error: 'niet gevonden' }, 404);
}
