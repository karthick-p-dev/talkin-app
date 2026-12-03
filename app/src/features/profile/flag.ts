const NAMES: Record<string, string> = {
  india: 'IN', spain: 'ES', japan: 'JP', brazil: 'BR', 'united states': 'US', usa: 'US', germany: 'DE', france: 'FR',
  korea: 'KR', 'south korea': 'KR', 'united kingdom': 'GB', uk: 'GB', italy: 'IT', china: 'CN', mexico: 'MX',
};

export function flagOf(country?: string | null): string {
  if (!country) return '';
  const t = country.trim();
  const code = /^[A-Za-z]{2}$/.test(t) ? t.toUpperCase() : NAMES[t.toLowerCase()];
  if (!code) return '';
  return String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}
