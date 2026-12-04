import { Face, JoinPolicy, nameOfFace, RoomDetail, RoomItem, SEATS } from '../../api/rooms';

export const langLabel = (code: string) => code.toUpperCase();

export function policyText(policy: JoinPolicy, host: Face) {
  if (policy === 'FOLLOWING') return `People ${nameOfFace(host)} follows`;
  if (policy === 'INVITE') return 'Invite only';
  return 'Everyone';
}

export function minutesText(iso: string, now = Date.now()) {
  const m = Math.floor((now - new Date(iso).getTime()) / 60000);
  return m < 1 ? 'just started' : `${m} min`;
}

export function roomSubtitle(room: RoomDetail, watching: boolean) {
  const seats = `${room.seatCount}/${SEATS}`;
  if (watching && room.voice) return `${langLabel(room.language)} · ${seats} · you are waiting`;
  if (watching) return `${langLabel(room.language)} · ${seats}${room.seatCount >= SEATS ? ' full' : ''} · you are watching`;
  return `${langLabel(room.language)} · ${seats} · ${minutesText(room.createdAt)}`;
}

export type JoinKind = 'join' | 'watch' | 'full';
export function joinKind(r: Pick<RoomItem, 'seatCount' | 'watcherCount'>): JoinKind {
  if (r.seatCount < SEATS) return 'join';
  return r.watcherCount < 10 ? 'watch' : 'full';
}
export const joinLabel = (k: JoinKind) => (k === 'join' ? 'Join' : k === 'watch' ? 'Watch' : 'Full');

export const EXPIRY_WARNING_MS = 5 * 60000;

export function remainingMs(endsAt: string | null | undefined, now = Date.now()) {
  return endsAt ? new Date(endsAt).getTime() - now : null;
}

export function timeLeftText(ms: number) {
  if (ms <= 0) return 'Ending now';
  const m = Math.floor(ms / 60000);
  return m < 1 ? 'Less than 1 min left' : `${m} min left`;
}
