import { i18n } from './index';
import { PSEUDO } from './languages';
import { pseudo } from './pseudo';

const cache = new Map<string, { of(code: string): string | undefined } | null>();

function names(lng: string) {
  if (cache.has(lng)) return cache.get(lng) ?? null;
  let dn: { of(code: string): string | undefined } | null = null;
  try {
    const DN = (Intl as unknown as { DisplayNames?: new (l: string[], o: { type: string }) => { of(code: string): string | undefined } }).DisplayNames;
    if (DN) dn = new DN([lng], { type: 'region' });
  } catch {
    dn = null;
  }
  cache.set(lng, dn);
  return dn;
}

// Country name in the app language. Uses the phone's own region names (Intl.DisplayNames), so no
// file per language is needed. Falls back to the English name when the phone cannot give one.
export function regionName(code: string, english: string): string {
  const lng = i18n.language || 'en';
  if (lng === PSEUDO) return pseudo(english);
  if (lng === 'en' || lng.startsWith('en-')) return english;
  try {
    const n = names(lng)?.of(code.toUpperCase());
    return n && n !== code.toUpperCase() ? n : english;
  } catch {
    return english;
  }
}
