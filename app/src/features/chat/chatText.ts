import { currentLanguage, t } from '../../i18n';

// English keeps the day-first style ("5 Mar 2020"); other languages use their own.
export const dateLocale = () => {
  const l = currentLanguage();
  return l === 'en' ? 'en-GB' : l;
};

export function shortDate(d: Date, withYear = false): string {
  if (Number.isNaN(d.getTime())) return String(d);
  return new Intl.DateTimeFormat(dateLocale(), { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) }).format(d);
}

export function lastSeenLabel(iso: string, now = Date.now()): string {
  const secs = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 1000));
  if (secs < 60) return t('chat.lastSeen.now');
  const mins = Math.floor(secs / 60);
  if (mins < 60) return t('chat.lastSeen.minutes', { count: mins });
  const hours = Math.floor(mins / 60);
  if (hours < 24) return t('chat.lastSeen.hours', { count: hours });
  const days = Math.floor(hours / 24);
  if (days === 1) return t('chat.lastSeen.yesterday');
  return t('chat.lastSeen.date', { date: shortDate(new Date(iso)) });
}
