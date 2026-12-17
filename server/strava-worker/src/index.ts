/**
 * Bridge for the Running Coach web app.
 *   /account/…  → accounts: log in on any device and find your profile back (see accounts.ts)
 *   /garmin/…   → Garmin Connect (see garmin.ts)
 *   GET /status → which parts are set up
 * Data lives in Cloudflare KV. The app itself has no other server.
 */
import { accountsReady, AccountEnv, handleAccount } from './accounts';
import { garminReady, GarminEnv, handleGarmin } from './garmin';

export interface Env extends GarminEnv, AccountEnv { APP_URL: string }
type Fetch = typeof fetch;

const cors = (env: Env) => ({
  'Access-Control-Allow-Origin': new URL(env.APP_URL).origin,
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
  Vary: 'Origin',
});
const json = (env: Env, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...cors(env) } });

export async function handle(req: Request, env: Env, f: Fetch = fetch): Promise<Response> {
  const url = new URL(req.url);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env) });
  if (url.pathname.startsWith('/garmin/')) return handleGarmin(req, env, f, (b, s) => json(env, b, s));
  if (url.pathname.startsWith('/account/')) return handleAccount(req, env, (b, s) => json(env, b, s));
  if (url.pathname === '/status' && req.method === 'GET') return json(env, { accounts: accountsReady(env), garmin: garminReady(env) });
  return json(env, { error: 'niet gevonden' }, 404);
}

export default { fetch: (req: Request, env: Env) => handle(req, env) };
