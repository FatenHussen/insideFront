import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { ar } from './ar';
import { en } from './en';
import { modulesAr, modulesEn } from './modules';

export type Lang = 'ar' | 'en';
const STORAGE_KEY = 'inside.lang';

const initial: Lang = (() => {
  try { return localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'ar'; } catch { return 'ar'; }
})();

/** NFR-USE-03: full RTL/LTR switching driven by language. */
function applyDirection(lang: Lang) {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
}

const isPlainObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Section strings (./modules) over the core ones: shared keys such as `nav` and `errors` merge, the rest add. */
function merge(base: Record<string, unknown>, extra: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(extra)) {
    out[key] = isPlainObject(out[key]) && isPlainObject(value) ? merge(out[key], value) : value;
  }
  return out;
}

void i18n.use(initReactI18next).init({
  resources: { ar: { translation: merge(ar, modulesAr) }, en: { translation: merge(en, modulesEn) } },
  lng: initial,
  fallbackLng: 'ar',
  interpolation: { escapeValue: false },
});
applyDirection(initial);

export function setLanguage(lang: Lang) {
  void i18n.changeLanguage(lang);
  applyDirection(lang);
  try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* storage unavailable */ }
}

export default i18n;
