// GET  /api/verify -> { enabled, siteKey, passed }   (does this visitor need the human check?)
// POST /api/verify { token } -> sets the pass cookie if Cloudflare Turnstile confirms a human.

import { gateEnabled, hasValidPass, makePassCookie, verifyTurnstile } from '../lib/gate.js';

export const config = { runtime: 'edge' };

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra },
  });

export default async function handler(req) {
  if (!gateEnabled()) return json({ enabled: false, passed: true });

  if (req.method === 'GET') {
    return json({
      enabled: true,
      siteKey: process.env.TURNSTILE_SITE_KEY,
      passed: await hasValidPass(req),
    });
  }

  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  let token = '';
  try {
    token = String((await req.json())?.token || '');
  } catch { /* fall through */ }
  if (!token || token.length > 4096) return json({ passed: false }, 400);

  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || undefined;
  if (!(await verifyTurnstile(token, ip))) return json({ passed: false }, 403);

  return json({ passed: true }, 200, { 'set-cookie': await makePassCookie() });
}
