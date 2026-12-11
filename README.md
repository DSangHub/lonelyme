# LonelyMe

A safe place for lonely people to connect, starting with **Lumi**, an AI companion powered by Anthropic's Claude.

## Files

- `index.html`: the landing page (now with "Talk to Lumi" buttons)
- `chat.html`: the chat page where people talk with Lumi
- `i18n/`: English text, the language list, the country-to-language table, and the translation script that runs in the browser
- `api/i18n.js`: translates site text with Claude (cached by Vercel's CDN)
- `api/geo.js`: returns the visitor's country
- `api/chat.js`: a Vercel Edge Function that sends messages to the Anthropic API and streams the replies back. Your API key stays on the server and never reaches the browser.

## Languages

The whole site works in 120 languages, and right-to-left languages such as Arabic, Hebrew, Persian and Urdu display correctly.

- **Automatic language.** On a first visit, the site picks the main language of the visitor's country. It finds the country from the visitor's IP address through Vercel's `x-vercel-ip-country` header (`/api/geo`), so there's no location permission prompt. If the visitor's browser language is also spoken in that country, that one wins (for example, Spanish for a Spanish speaker in the US). Without a country, it uses the browser language.
- **Language menu.** The globe menu lists every language by its own name. A visitor's choice is remembered in their browser.
- **How translation works.** English text lives in `i18n/strings.js`. The first time anyone asks for a language, `/api/i18n` has Claude translate it. Vercel's CDN then caches the result for a year, and each visitor's browser caches it too. So each language costs one translation per text change, not one per visitor.
- **Changing text.** Edit `i18n/strings.js` and bump `VERSION` so cached translations refresh.
- **Adding a language.** Add its code to `SUPPORTED` in `i18n/locales.js`.
- **Lumi's replies.** Lumi answers in whatever language the person writes in, and defaults to the page language. It flags crisis messages in any language, which shows the helpline banner. The 988 number is shown only for the US or when the country is unknown.

## Deploy (Vercel)

1. Import this repo into Vercel (no build step needed).
2. In **Project → Settings → Environment Variables**, add `ANTHROPIC_API_KEY` (get one at https://console.anthropic.com).
3. Optional: set `ANTHROPIC_MODEL` to override the default model (`claude-sonnet-5-5`).
4. Deploy, then open `/chat.html`.

## Safety built in

- Lumi always says it's an AI and never claims to be human. It keeps things platonic and never asks for money or personal details.
- Lumi gently encourages real-world connection, so people don't come to rely on it alone.
- If a message mentions suicide or self-harm, a crisis banner appears with 988 (US) and findahelpline.com, and Lumi responds with care. A "Need help now?" button is always visible.
- Conversations are kept only in the person's own browser (localStorage). Nothing is stored on the server.

## Bot protection

The chat is protected by Cloudflare Turnstile. A visitor passes a quick human check once, and most people never see a puzzle. They then get a signed, HttpOnly pass cookie that lasts 12 hours. `/api/chat` refuses any request without a valid pass, so scripts can't spend your Anthropic credits.

To turn it on:

1. Go to Cloudflare dashboard → **Turnstile** → **Add widget**. Add your domains (for example `lonelyme-git-main-county-count.vercel.app` and your own domain) and choose **Managed** mode.
2. In Vercel, add the environment variables `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`, then redeploy.

Until both keys are set, the gate stays off and the chat works without it.

Code: `lib/gate.js` (signing and checks) and `api/verify.js` (the human check endpoint).

## Before a public launch

- Add a rate limit to `/api/chat` in Vercel Firewall (for example, 30 requests per minute per IP). The bot gate blocks scripts, and the rate limit caps any one person.
- Set a monthly spend limit in the Anthropic Console.
- Write a privacy policy that explains messages are processed by Anthropic.
