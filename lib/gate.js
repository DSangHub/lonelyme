// Bot gate: a visitor proves they're human once with Cloudflare Turnstile, then gets a
// signed, HttpOnly cookie that /api/chat checks on every message.
// The gate is on only when TURNSTILE_SECRET_KEY is set (see README).

export const COOKIE = 'lm_pass';
export const PASS_SECONDS = 12 * 60 * 60; // 12 hours

export function gateEnabled() {
  return Boolean(process.env.TURNSTILE_SECRET_KEY && process.env.TURNSTILE_SITE_KEY);
}

const enc = new TextEncoder();

async function hmac(data) {
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode('lonelyme-gate:' + process.env.TURNSTILE_SECRET_KEY),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data));
  return btoa(String.fromCharCode(...new Uint8Array(sig)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function makePassCookie() {
  const exp = Math.floor(Date.now() / 1000) + PASS_SECONDS;
  const value = `${exp}.${await hmac(String(exp))}`;
  return `${COOKIE}=${value}; Path=/api; Max-Age=${PASS_SECONDS}; HttpOnly; Secure; SameSite=Lax`;
}

function readCookie(req, name) {
  const header = req.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}

// Constant-time string comparison.
function same(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function hasValidPass(req) {
  if (!gateEnabled()) return true;
  const value = readCookie(req, COOKIE);
  if (!value) return false;
  const [exp, sig] = value.split('.');
  if (!/^\d+$/.test(exp || '') || !sig) return false;
  if (Number(exp) < Date.now() / 1000) return false;
  return same(sig, await hmac(exp));
}

export async function verifyTurnstile(token, ip) {
  const form = new FormData();
  form.append('secret', process.env.TURNSTILE_SECRET_KEY);
  form.append('response', token);
  if (ip) form.append('remoteip', ip);
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: form,
    });
    const data = await res.json();
    if (!data.success) console.warn('Turnstile rejected', data['error-codes']);
    return Boolean(data.success);
  } catch (err) {
    console.error('Turnstile verify failed', err);
    return false;
  }
}
