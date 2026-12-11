// Shared by the browser (i18n/i18n.js) and the server (api/*.js).

// Every language offered in the picker. Non-English UI text is translated by Claude
// on first request and then cached (CDN + browser), so adding a code here is all it takes.
export const SUPPORTED = [
  'en', 'af', 'ak', 'am', 'ar', 'ay', 'az', 'be', 'bg', 'bn', 'bs', 'ca', 'ceb', 'ckb', 'co', 'cs', 'cy',
  'da', 'de', 'dv', 'el', 'eo', 'es', 'et', 'eu', 'fa', 'fi', 'fil', 'fr', 'fy', 'ga', 'gd', 'gl', 'gn',
  'gu', 'ha', 'haw', 'he', 'hi', 'hmn', 'hr', 'ht', 'hu', 'hy', 'id', 'ig', 'is', 'it', 'ja', 'jv', 'ka',
  'kk', 'km', 'kn', 'ko', 'ku', 'ky', 'lb', 'lg', 'ln', 'lo', 'lt', 'lv', 'mg', 'mi', 'mk', 'ml', 'mn',
  'mr', 'ms', 'mt', 'my', 'ne', 'nl', 'no', 'ny', 'om', 'or', 'pa', 'pl', 'ps', 'pt-BR', 'pt-PT', 'qu',
  'ro', 'ru', 'rw', 'sd', 'si', 'sk', 'sl', 'sm', 'sn', 'so', 'sq', 'sr', 'st', 'su', 'sv', 'sw', 'ta',
  'te', 'tg', 'th', 'ti', 'tk', 'tn', 'tr', 'tt', 'ug', 'uk', 'ur', 'uz', 'vi', 'wo', 'xh', 'yi', 'yo',
  'zh-Hans', 'zh-Hant', 'zu',
];

export const RTL = new Set(['ar', 'ckb', 'dv', 'fa', 'he', 'ps', 'sd', 'ug', 'ur', 'yi']);

// Country (ISO 3166-1 alpha-2) -> languages spoken there, most common first.
const COUNTRY_TABLE = `
AD:ca AE:ar AF:ps,fa AG:en AI:en AL:sq AM:hy AO:pt-PT AR:es AS:en AT:de AU:en AW:nl AZ:az
BA:bs,hr,sr BB:en BD:bn BE:nl,fr,de BF:fr BG:bg BH:ar BI:fr BJ:fr BM:en BN:ms BO:es,qu,ay BR:pt-BR
BS:en BT:en BW:en,tn BY:be,ru BZ:en CA:en,fr CD:fr,ln CF:fr CG:fr,ln CH:de,fr,it CI:fr CL:es CM:fr,en
CN:zh-Hans CO:es CR:es CU:es CV:pt-PT CW:nl CY:el,tr CZ:cs DE:de DJ:fr,ar DK:da DM:en DO:es DZ:ar,fr
EC:es EE:et EG:ar ER:ti,ar ES:es,ca,eu,gl ET:am,om FI:fi,sv FJ:en FM:en FO:da FR:fr GA:fr GB:en,cy,gd
GD:en GE:ka GF:fr GG:en GH:en,ak GI:en GL:da GM:en GN:fr GP:fr GQ:es GR:el GT:es GU:en GW:pt-PT GY:en
HK:zh-Hant,en HN:es HR:hr HT:ht,fr HU:hu ID:id,jv,su IE:en,ga IL:he,ar IM:en
IN:hi,en,bn,te,mr,ta,ur,gu,kn,ml,pa,or IQ:ar,ckb IR:fa IS:is IT:it JE:en JM:en JO:ar JP:ja KE:sw,en
KG:ky,ru KH:km KI:en KM:ar,fr KN:en KP:ko KR:ko KW:ar KY:en KZ:kk,ru LA:lo LB:ar,fr LC:en LI:de
LK:si,ta LR:en LS:st,en LT:lt LU:lb,fr,de LV:lv LY:ar MA:ar,fr MC:fr MD:ro ME:sr MG:mg,fr MH:en
MK:mk ML:fr MM:my MN:mn MO:zh-Hant,pt-PT MQ:fr MR:ar MT:mt,en MU:en,fr MV:dv MW:ny,en MX:es MY:ms
MZ:pt-PT NA:en NC:fr NE:fr,ha NG:en,ha,yo,ig NI:es NL:nl,fy NO:no NP:ne NR:en NZ:en,mi OM:ar PA:es
PE:es,qu PF:fr PG:en PH:fil,en,ceb PK:ur,en,pa,sd PL:pl PR:es,en PS:ar PT:pt-PT PW:en PY:es,gn QA:ar
RE:fr RO:ro RS:sr RU:ru,tt RW:rw,fr,en SA:ar SB:en SC:fr,en SD:ar SE:sv SG:en,zh-Hans,ms,ta SI:sl
SK:sk SL:en SM:it SN:fr,wo SO:so SR:nl SS:en ST:pt-PT SV:es SY:ar SZ:en TD:fr,ar TG:fr TH:th TJ:tg
TL:pt-PT TM:tk TN:ar,fr TO:en TR:tr,ku TT:en TV:en TW:zh-Hant TZ:sw,en UA:uk UG:en,sw,lg US:en,es
UY:es UZ:uz VA:it VC:en VE:es VI:en VN:vi VU:en,fr WS:sm,en XK:sq YE:ar YT:fr ZA:en,zu,xh,af
ZM:en ZW:en,sn
`;

export const COUNTRY_LANGS = Object.fromEntries(
  COUNTRY_TABLE.trim().split(/\s+/).map((pair) => {
    const [cc, langs] = pair.split(':');
    return [cc, langs.split(',')];
  }),
);

// Map any BCP-47 tag (e.g. "pt-BR", "zh-TW", "es-MX", "tl") to a supported code, or null.
export function normalizeLang(tag) {
  if (!tag) return null;
  const t = String(tag).trim();
  const lower = t.toLowerCase();
  const exact = SUPPORTED.find((c) => c.toLowerCase() === lower);
  if (exact) return exact;
  const [base, region] = lower.split(/[-_]/);
  if (base === 'zh') {
    return ['tw', 'hk', 'mo', 'hant'].includes(region) ? 'zh-Hant' : 'zh-Hans';
  }
  if (base === 'pt') return region === 'pt' || region === 'ao' || region === 'mz' ? 'pt-PT' : 'pt-BR';
  if (base === 'tl') return 'fil';
  if (base === 'iw') return 'he';
  if (base === 'nb' || base === 'nn') return 'no';
  if (base === 'in') return 'id';
  return SUPPORTED.includes(base) ? base : null;
}

// The language's own name for itself, e.g. "français", "日本語".
export function nativeName(code) {
  try {
    const name = new Intl.DisplayNames([code], { type: 'language' }).of(code);
    if (name && name !== code) return name.charAt(0).toLocaleUpperCase(code) + name.slice(1);
  } catch { /* unknown to this runtime */ }
  return code;
}

export function englishName(code) {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) || code;
  } catch {
    return code;
  }
}
