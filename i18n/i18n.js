// Client-side translation for LonelyMe pages.
//
// Language choice, in order:
//   1. A language the visitor picked themselves (remembered in this browser)
//   2. The main language of the country they're visiting from (from their IP address via /api/geo),
//      preferring a browser language that is also spoken there (e.g. Spanish speakers in the US)
//   3. Their browser's language
//   4. English
//
// Markup: data-i18n="key" sets text; data-i18n-placeholder / -alt / -title / -aria-label set attributes;
// <html data-i18n-title="key"> sets the page title. <select data-lang-picker> becomes a language menu.

import { STRINGS, VERSION } from './strings.js';
import { SUPPORTED, RTL, COUNTRY_LANGS, normalizeLang, nativeName, englishName } from './locales.js';

const LANG_KEY = 'lonelyme-lang';
const COUNTRY_KEY = 'lonelyme-country';
const ATTRS = ['placeholder', 'alt', 'title', 'aria-label'];

const safe = (storage) => ({
  get(k) { try { return storage().getItem(k); } catch { return null; } },
  set(k, v) { try { storage().setItem(k, v); } catch { /* storage blocked */ } },
});
const local = safe(() => window.localStorage);
const session = safe(() => window.sessionStorage);

const ALL_ENGLISH = Object.assign({}, ...Object.values(STRINGS));
let dict = {};
const state = { lang: 'en', country: null, dir: 'ltr' };

export function t(key) {
  return dict[key] ?? ALL_ENGLISH[key] ?? key;
}
export function getState() {
  return { ...state };
}

// ---- Country (IP-based, no permission prompt) ----
export const countryReady = (async () => {
  const cached = session.get(COUNTRY_KEY);
  if (cached !== null) return cached || null;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1500);
    const res = await fetch('/api/geo', { signal: ctrl.signal });
    clearTimeout(timer);
    const { country } = res.ok ? await res.json() : {};
    session.set(COUNTRY_KEY, country || '');
    return country || null;
  } catch {
    return null;
  }
})().then((c) => (state.country = c));

function browserLangs() {
  const list = navigator.languages?.length ? navigator.languages : [navigator.language];
  return list.map(normalizeLang).filter(Boolean);
}

async function detectLang() {
  const saved = normalizeLang(local.get(LANG_KEY));
  if (saved) return saved;
  const country = await countryReady;
  const browser = browserLangs();
  const spoken = country && COUNTRY_LANGS[country];
  if (spoken) return spoken.find((l) => browser.includes(l)) || spoken[0];
  return browser[0] || 'en';
}

// ---- Applying text ----
export function apply(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  for (const attr of ATTRS) {
    root.querySelectorAll(`[data-i18n-${attr}]`).forEach((el) => {
      el.setAttribute(attr, t(el.getAttribute(`data-i18n-${attr}`)));
    });
  }
  const titleKey = document.documentElement.dataset.i18nTitle;
  if (titleKey) document.title = t(titleKey);
}

function setDirection(lang) {
  const base = lang.split('-')[0];
  state.dir = RTL.has(base) ? 'rtl' : 'ltr';
  document.documentElement.lang = lang;
  document.documentElement.dir = state.dir;
}

function reveal() {
  document.documentElement.classList.remove('i18n-loading');
}

// ---- Translations (browser cache -> CDN-cached API) ----
const cacheKey = (lang, group) => `lonelyme-i18n:${VERSION}:${lang}:${group}`;

function cachedGroup(lang, group) {
  const raw = local.get(cacheKey(lang, group));
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

async function fetchGroup(lang, group) {
  const url = `/api/i18n?lang=${encodeURIComponent(lang)}&group=${encodeURIComponent(group)}&v=${VERSION}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`i18n ${group}: ${res.status}`);
  const data = await res.json();
  const clean = {};
  for (const key of Object.keys(STRINGS[group])) {
    if (typeof data[key] === 'string') clean[key] = data[key];
  }
  local.set(cacheKey(lang, group), JSON.stringify(clean));
  return clean;
}

// ---- Language picker ----
function buildPickers(current) {
  const options = SUPPORTED.map((code) => {
    const native = nativeName(code);
    const english = englishName(code);
    const label = native.toLowerCase() === english.toLowerCase() ? native : `${native} · ${english}`;
    return { code, native, label };
  }).sort((a, b) => a.native.localeCompare(b.native, 'en'));

  document.querySelectorAll('select[data-lang-picker]').forEach((sel) => {
    sel.innerHTML = '';
    for (const o of options) {
      const opt = document.createElement('option');
      opt.value = o.code;
      opt.textContent = o.label;
      opt.lang = o.code;
      if (o.code === current) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.addEventListener('change', () => {
      local.set(LANG_KEY, sel.value);
      location.reload();
    });
  });
}

function toast(lang, show) {
  let el = document.getElementById('i18n-toast');
  if (show && !el) {
    el = document.createElement('div');
    el.id = 'i18n-toast';
    el.setAttribute('role', 'status');
    el.style.cssText =
      'position:fixed;top:76px;left:50%;transform:translateX(-50%);z-index:60;background:#1e3a8a;color:#fff;' +
      'padding:8px 16px;border-radius:9999px;font-size:14px;box-shadow:0 4px 14px rgba(0,0,0,.15);';
    el.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> <span></span>';
    el.querySelector('span').textContent = nativeName(lang);
    document.body.appendChild(el);
  } else if (!show && el) {
    el.remove();
  }
}

/**
 * Translate the page. Resolves once the page shows its final language
 * (fires a "i18n:change" event on document whenever the text changes).
 */
export async function initI18n({ groups }) {
  for (const g of groups) Object.assign(dict, STRINGS[g]);

  const lang = await detectLang();
  state.lang = lang;
  setDirection(lang);
  buildPickers(lang);

  if (lang === 'en') {
    apply();
    reveal();
    return getState();
  }

  const missing = [];
  for (const g of groups) {
    const c = cachedGroup(lang, g);
    if (c) Object.assign(dict, c);
    else missing.push(g);
  }
  apply();
  reveal();
  document.dispatchEvent(new CustomEvent('i18n:change'));

  if (missing.length) {
    toast(lang, true);
    const results = await Promise.allSettled(missing.map((g) => fetchGroup(lang, g)));
    for (const r of results) {
      if (r.status === 'fulfilled') Object.assign(dict, r.value);
      else console.warn('Translation failed, showing English:', r.reason);
    }
    toast(lang, false);
    apply();
    document.dispatchEvent(new CustomEvent('i18n:change'));
  }
  return getState();
}
