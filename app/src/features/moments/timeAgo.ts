import { t } from '../../i18n';

// Short units ("5 min", "3 h") come from the locale file so each language can write its own.
export function timeAgo(iso: string, now: number = Date.now()): string {
  const s = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return t('moments.ago.now');
  const m = Math.floor(s / 60);
  if (m < 60) return t('moments.ago.min', { count: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t('moments.ago.hour', { count: h });
  const d = Math.floor(h / 24);
  return d < 7 ? t('moments.ago.day', { count: d }) : t('moments.ago.week', { count: Math.floor(d / 7) });
}
