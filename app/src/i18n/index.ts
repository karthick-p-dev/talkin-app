import i18n from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';
import { getLocales } from 'expo-localization';
import en from './locales/en.json';
import es from './locales/es.json';
import hi from './locales/hi.json';
import ta from './locales/ta.json';
import fr from './locales/fr.json';
import de from './locales/de.json';
import it from './locales/it.json';
import pt from './locales/pt.json';
import nl from './locales/nl.json';
import sv from './locales/sv.json';
import pl from './locales/pl.json';
import tr from './locales/tr.json';
import id from './locales/id.json';
import { PSEUDO, APP_LANGUAGES } from './languages';
import { pseudoTree } from './pseudo';

export { PSEUDO, APP_LANGUAGES };

// Languages that have a locale file. Add a code here when its file lands in ./locales.
const FILES: Record<string, object> = { en, es, hi, ta, fr, de, it, pt, nl, sv, pl, tr, id };
export const availableLanguages = () => Object.keys(FILES);
export const isAvailable = (code?: string | null): code is string => !!code && code in FILES;

const devPseudo = () => typeof __DEV__ !== 'undefined' && __DEV__;
export const pseudoEnabled = devPseudo;

function load(code: string): boolean {
  if (code === PSEUDO) {
    if (!devPseudo()) return false;
    if (!i18n.hasResourceBundle(PSEUDO, 'translation')) i18n.addResourceBundle(PSEUDO, 'translation', pseudoTree(en));
    return true;
  }
  if (!isAvailable(code)) return false;
  if (!i18n.hasResourceBundle(code, 'translation')) i18n.addResourceBundle(code, 'translation', FILES[code]);
  return true;
}

if (!i18n.isInitialized) {
  i18n.use(initReactI18next).init({
    resources: { en: { translation: en } },
    lng: 'en',
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
    returnNull: false,
    initAsync: false,
    react: { useSuspense: false },
  });
}

export function deviceLanguage(): string | undefined {
  try {
    for (const l of getLocales()) {
      const tag = l.languageTag ?? '';
      const code = l.languageCode ?? tag.split('-')[0];
      if (code === 'zh') {
        const hant = /Hant|TW|HK|MO/i.test(tag);
        const c = hant ? 'zh-Hant' : 'zh-Hans';
        if (isAvailable(c)) return c;
      } else if (code && isAvailable(code)) return code;
    }
  } catch {
    // no locale information: fall through to English
  }
  return undefined;
}

// Order: profile, then the value saved on the phone, then the phone's own language, else English.
export function resolveLanguage(o: { profile?: string | null; saved?: string | null; device?: string | null }): string {
  if (devPseudo() && o.saved === PSEUDO) return PSEUDO;
  for (const c of [o.profile, o.saved, o.device]) {
    if (c && (isAvailable(c) || (c === PSEUDO && devPseudo()))) return c;
  }
  return 'en';
}

export async function setAppLanguage(code: string): Promise<void> {
  const target = load(code) ? code : 'en';
  if (i18n.language !== target) await i18n.changeLanguage(target);
}

export const currentLanguage = () => (i18n.language === PSEUDO ? 'en' : i18n.language || 'en');

export const t = (key: string, o?: Record<string, unknown>): string => (i18n.t as unknown as (k: string, o?: object) => string)(key, o);
export const hasKey = (key: string) => i18n.exists(key);
export function useT() {
  return useTranslation().t as unknown as (key: string, o?: Record<string, unknown>) => string;
}
export { i18n };

export function formatDate(d: Date | number | string, o: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }): string {
  return new Intl.DateTimeFormat(currentLanguage(), o).format(new Date(d));
}
export function formatTime(d: Date | number | string): string {
  return new Intl.DateTimeFormat(currentLanguage(), { hour: 'numeric', minute: '2-digit' }).format(new Date(d));
}
export function formatNumber(n: number, o?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(currentLanguage(), o).format(n);
}
export function formatRelative(ms: number, now: number = Date.now()): string {
  const diff = ms - now;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(currentLanguage(), { numeric: 'auto' });
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [['second', 1000], ['minute', 60000], ['hour', 3600000], ['day', 86400000], ['week', 604800000], ['month', 2592000000], ['year', 31536000000]];
  let unit: Intl.RelativeTimeFormatUnit = 'second';
  let size = 1000;
  for (const [u, s] of steps) if (abs >= s) { unit = u; size = s; }
  return rtf.format(Math.round(diff / size), unit);
}
