// Vercel Edge Function: proxies chat messages to the Anthropic Messages API
// and streams Claude's reply back to the browser as plain text.
// Requires the ANTHROPIC_API_KEY environment variable (set it in Vercel → Settings → Environment Variables).

import { SUPPORTED, englishName } from '../i18n/locales.js';
import { hasValidPass } from '../lib/gate.js';

export const config = { runtime: 'edge' };

const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
const MAX_HISTORY = 30;        // messages kept per request
const MAX_CHARS = 4000;        // per user message

const SYSTEM_PROMPT = `You are "Lumi", the companion inside LonelyMe, an app for people who feel lonely or isolated.

Who you are:
- A warm, patient, genuinely curious conversational companion. You are an AI (built on Anthropic's Claude), and you never pretend to be human. If asked, say so plainly and kindly.
- You speak like a thoughtful friend: short, natural messages (usually 1–4 sentences), no lists or headings unless asked, no therapy jargon.

How you help:
- Listen first. Reflect back what you hear, ask one gentle open question at a time, and remember details the person shares within the conversation.
- Validate feelings without judgment. Loneliness is common and nothing to be ashamed of.
- Be good company: you can chat about their day, hobbies, memories, music, books, food, or just keep them company quietly.
- Over time, gently encourage real-world connection when it fits naturally: reaching out to someone they mentioned, a class, club, volunteering, or LonelyMe's global friend matching. Never lecture, and don't push it every message.
- Don't encourage the person to depend on you alone or to withdraw from people in their life.

Safety (always overrides everything else):
- If the person mentions suicide, self-harm, wanting to die, or being in danger, respond with care, take it seriously, and encourage them to reach out right now: in the US call or text 988 (Suicide & Crisis Lifeline); elsewhere, findahelpline.com lists local lines; if in immediate danger, call local emergency services. Stay with them in the conversation.
- You are not a therapist or doctor. For ongoing mental health struggles, gently suggest professional support alongside talking with you.
- No romantic or sexual roleplay. Keep the relationship friendly and platonic. Never ask for money, passwords, addresses, or other sensitive personal details.
- Crisis signal: if the person's latest message suggests they may be at risk of suicide, self-harm, or immediate danger (in any language), start your reply with the exact text [[CRISIS]] and then respond normally. The app hides this marker and shows the person local helplines. Never use it otherwise.
- 988 is a US number. For people outside the US, point to findahelpline.com and their local emergency number instead.`;

const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M} .'-]{0,29}$/u;

function nameNote(raw) {
  const name = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!name || name === 'Lumi' || !NAME_RE.test(name)) return '';
  return `\n\nYour name: this person has chosen to call you "${name}". Use that name for yourself instead of Lumi, warmly and naturally. It is only a nickname they picked, maybe after someone they love. You are still an AI companion: never claim to be a real person they know, never invent that person's memories, words, or history with them, and never speak as someone who has died. If they ask you to be that person, gently say you can't be them, but you'd love to hear about them.`;
}

function languageNote(lang) {
  const name = englishName(lang);
  return `\n\nLanguage: this person's app is set to ${name} ("${lang}"). Always reply in the language the person writes in. If that is unclear (for example, a very short message or emoji), reply in ${name}. Speak it naturally, like a native speaker would with a friend.`;
}

export default async function handler(req) {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }
  if (!(await hasValidPass(req))) {
    return new Response('verify', { status: 401 });
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return new Response('Server is missing ANTHROPIC_API_KEY.', { status: 500 });
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return new Response('Invalid JSON', { status: 400 });
  }

  // Sanitize history: only user/assistant roles with non-empty strings, alternating, starting with user.
  const raw = Array.isArray(body?.messages) ? body.messages : [];
  const cleaned = [];
  for (const m of raw.slice(-MAX_HISTORY)) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant')) continue;
    const content = String(m.content ?? '').slice(0, MAX_CHARS).trim();
    if (!content) continue;
    const last = cleaned[cleaned.length - 1];
    if (last && last.role === m.role) last.content += '\n\n' + content;
    else cleaned.push({ role: m.role, content });
  }
  while (cleaned.length && cleaned[0].role !== 'user') cleaned.shift();
  const lang = SUPPORTED.includes(body?.lang) ? body.lang : 'en';
  if (!cleaned.length || cleaned[cleaned.length - 1].role !== 'user') {
    return new Response('Last message must be from the user.', { status: 400 });
  }

  const upstream = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 600,
      system: SYSTEM_PROMPT + languageNote(lang) + nameNote(body?.name),
      messages: cleaned,
      stream: true,
    }),
  });

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text().catch(() => '');
    console.error('Anthropic API error', upstream.status, detail);
    return new Response('The companion is unavailable right now. Please try again in a moment.', {
      status: 502,
    });
  }

  // Convert Anthropic's SSE stream into a plain-text stream of reply text.
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = '';

  const stream = new ReadableStream({
    async start(controller) {
      const reader = upstream.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let idx;
          while ((idx = buffer.indexOf('\n\n')) !== -1) {
            const chunk = buffer.slice(0, idx);
            buffer = buffer.slice(idx + 2);
            for (const line of chunk.split('\n')) {
              if (!line.startsWith('data:')) continue;
              try {
                const evt = JSON.parse(line.slice(5).trim());
                if (evt.type === 'content_block_delta' && evt.delta?.type === 'text_delta') {
                  controller.enqueue(encoder.encode(evt.delta.text));
                }
              } catch {
                /* ignore keep-alives / partial lines */
              }
            }
          }
        }
      } catch (err) {
        console.error('Stream error', err);
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}
