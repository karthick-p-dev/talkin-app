import { t } from '../../i18n';
import { Face, JoinPolicy, nameOfFace, RoomDetail, RoomItem, SEATS } from '../../api/rooms';

export const langLabel = (code: string) => code.toUpperCase();

export function policyText(policy: JoinPolicy, host: Face) {
  if (policy === 'FOLLOWING') return t('rooms.policy.following', { name: nameOfFace(host) });
  if (policy === 'INVITE') return t('rooms.policy.invite');
  return t('rooms.policy.everyone');
}

export function minutesText(iso: string, now = Date.now()) {
  const m = Math.floor((now - new Date(iso).getTime()) / 60000);
  return m < 1 ? t('rooms.time.justStarted') : t('rooms.time.min', { count: m });
}

export function roomSubtitle(room: RoomDetail, watching: boolean) {
  const seats = `${room.seatCount}/${SEATS}`;
  if (watching && room.voice) return t('rooms.subtitle.waiting', { lang: langLabel(room.language), seats });
  if (watching) return t(room.seatCount >= SEATS ? 'rooms.subtitle.watchingFull' : 'rooms.subtitle.watching', { lang: langLabel(room.language), seats });
  return t('rooms.subtitle.running', { lang: langLabel(room.language), seats, time: minutesText(room.createdAt) });
}

export type JoinKind = 'join' | 'watch' | 'full';
export function joinKind(r: Pick<RoomItem, 'seatCount' | 'watcherCount'>): JoinKind {
  if (r.seatCount < SEATS) return 'join';
  return r.watcherCount < 10 ? 'watch' : 'full';
}
export const joinLabel = (k: JoinKind) => (k === 'join' ? t('rooms.join.join') : k === 'watch' ? t('rooms.join.watch') : t('rooms.join.full'));

export const EXPIRY_WARNING_MS = 5 * 60000;

export function remainingMs(endsAt: string | null | undefined, now = Date.now()) {
  return endsAt ? new Date(endsAt).getTime() - now : null;
}

export function timeLeftText(ms: number) {
  if (ms <= 0) return t('rooms.time.endingNow');
  const m = Math.floor(ms / 60000);
  return m < 1 ? t('rooms.time.lessThanMin') : t('rooms.time.minLeft', { count: m });
}
