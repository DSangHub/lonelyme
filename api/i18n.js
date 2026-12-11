// GET /api/i18n?lang=fr&group=home&v=1
// Returns { "key": "translated text", ... } for one group of site strings.
// Translations are made by Claude the first time a language is requested, then cached by
// Vercel's CDN for a year (the `v` parameter changes whenever the English text changes),
// so each language is only translated once per version.

import { STRINGS } from '../i18n/strings.js';
import { SUPPORTED, englishName } from '../i18n/locales.js';

const MODEL = process.env.ANTHROPIC_TRANSLATE_MODEL || process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';

function json(data, status = 200, cache = 'no-store') {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
  });
}

export async function GET(request) {
  const url = new URL(request.url);
  const lang = url.searchParams.get('lang') || '';
  const group = url.searchParams.get('group') || '';

  if (!SUPPORTED.includes(lang)) return json({ error: 'Unsupported language' }, 400);
  if (!Object.hasOwn(STRINGS, group)) return json({ error: 'Unknown group' }, 400);

  const source = STRINGS[group];
  if (lang === 'en') return json(source, 200, 'public, max-age=3600');
  if (!process.env.ANTHROPIC_API_KEY) return json({ error: 'Server is missing ANTHROPIC_API_KEY' }, 500);

  const name = englishName(lang);
  const system = `You translate the user interface of LonelyMe, a warm, gentle app that helps lonely people make friends and talk with Lumi, an AI companion.
Translate every value of the JSON object you receive into ${name} (language code "${lang}").
- Keep every key exactly as it is. Return the same keys, nothing more and nothing less.
- Keep "LonelyMe", "Lumi", "Claude" and "Anthropic" unchanged. Keep numbers, prices, emoji, "988", email placeholders and the "•" and "—" separators.
- Sound natural and kind, the way a caring local app would talk to a friend. Use the informal-but-respectful register that is normal for apps in ${name}.
- Keep button labels short.
Reply with only the JSON object, with no commentary and no code fences.`;

  let upstream;
  try {
    upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 8000,
        system,
        messages: [{ role: 'user', content: JSON.stringify(source, null, 1) }],
      }),
    });
  } catch (err) {
    console.error('Translate fetch failed', err);
    return json({ error: 'Translation unavailable' }, 502);
  }

  if (!upstream.ok) {
    console.error('Anthropic API error', upstream.status, await upstream.text().catch(() => ''));
    return json({ error: 'Translation unavailable' }, 502);
  }

  const data = await upstream.json();
  const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  let parsed;
  try {
    parsed = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  } catch {
    console.error('Could not parse translation', text.slice(0, 500));
    return json({ error: 'Translation unavailable' }, 502);
  }

  // Keep only known keys with string values; fall back to English for anything missing.
  const out = {};
  let translated = 0;
  for (const [key, en] of Object.entries(source)) {
    const v = parsed?.[key];
    if (typeof v === 'string' && v.trim()) {
      out[key] = v;
      translated++;
    } else {
      out[key] = en;
    }
  }
  const complete = translated >= Object.keys(source).length * 0.9;

  return json(
    out,
    200,
    complete
      ? 'public, max-age=86400, s-maxage=31536000, stale-while-revalidate=86400'
      : 'no-store',
  );
}
