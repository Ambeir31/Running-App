/**
 * Accounts on the bridge (server/strava-worker/src/accounts.ts): log in on any device and find your
 * profile back. Only the bridge and this device ever see the data; the password never leaves this call.
 */
export interface AccountLink { user: string; token: string; /** Server version this device last saw. */ syncedAt?: number }
export interface Remote<T> { updatedAt: number; data: T | null }
type Fetch = typeof fetch;

/** Thrown when the session is no longer valid: log in again. */
export class Relogin extends Error { constructor() { super('Log opnieuw in.'); } }

async function call<T>(bridge: string, path: string, init: RequestInit & { token?: string } = {}, f: Fetch = fetch): Promise<{ status: number; body: T }> {
  if (!bridge) throw new Error('Het adres van de tussenserver ontbreekt.');
  let r: Response;
  try {
    r = await f(`${bridge}/account${path}`, {
      ...init, cache: 'no-store',
      headers: { 'Content-Type': 'application/json', ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}) },
    });
  } catch { throw new Error('Geen verbinding met de server. Probeer het zo opnieuw.'); }
  const body = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (r.status === 401 && init.token) throw new Relogin();
  if (!r.ok && r.status !== 409) throw new Error(body.error ?? `Er ging iets mis (${r.status}).`);
  return { status: r.status, body };
}

export async function signIn(bridge: string, user: string, pass: string, create: boolean, f?: Fetch): Promise<AccountLink> {
  const { body } = await call<{ token: string; user: string }>(bridge, create ? '/register' : '/login', { method: 'POST', body: JSON.stringify({ user: user.trim(), pass }) }, f);
  return { user: body.user, token: body.token };
}

export async function pull<T>(bridge: string, token: string, f?: Fetch): Promise<Remote<T>> {
  return (await call<Remote<T>>(bridge, '/data', { token }, f)).body;
}

/** Save; `conflict` holds the newer copy on the server when another device saved after `base`. */
export async function push<T>(bridge: string, token: string, data: T, base: number, f?: Fetch): Promise<{ updatedAt: number; conflict?: Remote<T> }> {
  const { status, body } = await call<Remote<T> & { updatedAt: number }>(bridge, '/data', { method: 'PUT', token, body: JSON.stringify({ data, base }) }, f);
  return status === 409 ? { updatedAt: body.updatedAt, conflict: body } : { updatedAt: body.updatedAt };
}

export const signOut = (bridge: string, token: string, f?: Fetch) => call(bridge, '/logout', { method: 'POST', token }, f).catch(() => undefined);
export const changePassword = (bridge: string, token: string, pass: string, next: string, f?: Fetch) =>
  call(bridge, '/password', { method: 'POST', token, body: JSON.stringify({ pass, next }) }, f);
export const deleteAccount = (bridge: string, token: string, pass: string, f?: Fetch) =>
  call(bridge, '/delete', { method: 'POST', token, body: JSON.stringify({ pass }) }, f);

/** Check before sending: same rules as the server. */
export function credentialProblem(user: string, pass: string): string | undefined {
  if (!/^[a-z0-9._+@-]{3,64}$/.test(user.trim().toLowerCase())) return 'Kies een gebruikersnaam van 3 tot 64 tekens: letters, cijfers, . _ - @ (je e-mailadres mag ook).';
  if (pass.length < 8) return 'Je wachtwoord moet minstens 8 tekens hebben.';
  return undefined;
}
