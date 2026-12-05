import { hasKey, t } from '../i18n';
import { ApiClient, ApiError } from './client';

export type JoinPolicy = 'EVERYONE' | 'FOLLOWING' | 'INVITE';
export type RoomRole = 'HOST' | 'COHOST' | 'MEMBER' | 'WATCHER';

export const SEATS = 10;
export const WATCHERS = 10;
export const ROOM_PAGE_SIZE = 20;
export const TOPIC_MAX = 60;
export const MESSAGE_MAX = 500;

export interface Face {
  userId: number;
  displayName: string | null;
  username: string;
  avatar: { initials: string; color: string } | null;
  country: string | null;
  gender: string | null;
  age: number | null;
}

export interface RoomMember {
  user: Face;
  role: RoomRole;
  handRaised: boolean;
  joinedAt: string;
  muted?: boolean;
  muteLocked?: boolean;
}

export interface IceServerInfo {
  urls: string[];
  username?: string;
  credential?: string;
}

export interface RoomDetail {
  id: number;
  topic: string;
  language: string;
  joinPolicy: JoinPolicy;
  state: 'LIVE' | 'ENDED';
  autoAccept: boolean;
  voice?: boolean;
  host: Face;
  members: RoomMember[];
  seated?: { userId: number; joinedAt: string }[];
  iceServers?: IceServerInfo[];
  myRole: RoomRole | null;
  seatCount: number;
  watcherCount: number;
  createdAt: string;
  endsAt?: string | null;
}

export interface RoomItem {
  id: number;
  topic: string;
  language: string;
  host: Face;
  seatCount: number;
  watcherCount: number;
  joinPolicy: JoinPolicy;
  voice?: boolean;
  firstFaces: Face[];
}

export interface RoomPage {
  items: RoomItem[];
  page: number;
  hasMore: boolean;
}

export interface RoomMessage {
  id: number;
  roomId: number;
  senderId: number;
  sender: Face;
  body: string;
  clientId: string | null;
  createdAt: string;
}

export interface RoomMessagePage {
  items: RoomMessage[];
  nextBefore: number | null;
}

export const listRooms = (api: ApiClient, page = 0) => api.get<RoomPage>(`/api/rooms?paged=true&page=${page}`);
export const getRoom = (api: ApiClient, id: number) => api.get<RoomDetail>(`/api/rooms/${id}`);
export const createRoom = (api: ApiClient, topic: string, language: string, joinPolicy: JoinPolicy, voice = false) =>
  api.post<RoomDetail>('/api/rooms', { topic, language, joinPolicy, voice });
export const muteMe = (api: ApiClient, id: number, mute: boolean) => api.post<void>(`/api/rooms/${id}/me/${mute ? 'mute' : 'unmute'}`);
export const muteMember = (api: ApiClient, id: number, userId: number, lock: boolean) =>
  api.post<void>(`/api/rooms/${id}/members/${userId}/mute`, { lock });
export const joinRoom = (api: ApiClient, id: number) => api.post<RoomDetail>(`/api/rooms/${id}/join`);
export const leaveRoom = (api: ApiClient, id: number) => api.post<void>(`/api/rooms/${id}/leave`);
export const endRoom = (api: ApiClient, id: number) => api.post<void>(`/api/rooms/${id}/end`);
export const raiseHand = (api: ApiClient, id: number) => api.post<void>(`/api/rooms/${id}/raise-hand`);
export const lowerHand = (api: ApiClient, id: number) => api.post<void>(`/api/rooms/${id}/lower-hand`);
export const setAutoAccept = (api: ApiClient, id: number, enabled: boolean) => api.post<void>(`/api/rooms/${id}/auto-accept`, { enabled });
export type MemberAction = 'accept' | 'decline' | 'remove' | 'cohost' | 'uncohost' | 'unmute';
export const memberAction = (api: ApiClient, id: number, userId: number, action: MemberAction) =>
  api.post<void>(`/api/rooms/${id}/members/${userId}/${action}`);
export const sendRoomMessage = (api: ApiClient, id: number, body: string, clientId: string) =>
  api.post<RoomMessage>(`/api/rooms/${id}/messages`, { body, clientId });
export const roomMessages = (api: ApiClient, id: number, before?: number | null) =>
  api.get<RoomMessagePage>(`/api/rooms/${id}/messages?limit=50${before ? `&before=${before}` : ''}`);
export const reportRoom = (api: ApiClient, id: number, reason: string, memberId: number) =>
  api.post<void>(`/api/rooms/${id}/report`, { reason, memberId });

export function errorCode(e: unknown): string | null {
  if (e instanceof ApiError && e.body && typeof e.body === 'object') return String((e.body as { code?: unknown }).code ?? '') || null;
  return null;
}

// A known server code shows its own translated text first; otherwise the server text; otherwise the fallback.
export function errorText(e: unknown, fallback: string): string {
  const code = errorCode(e);
  if (code && hasKey(`errors.${code}`)) return t(`errors.${code}`);
  if (e instanceof ApiError && e.body && typeof e.body === 'object') {
    const m = (e.body as { error?: unknown }).error;
    if (typeof m === 'string' && m) return m;
  }
  return fallback;
}

export const nameOfFace = (f: Face | null | undefined) => f?.displayName || f?.username || t('common.someone');
export const initialsOfFace = (f: Face) =>
  f.avatar?.initials || nameOfFace(f).trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');

export type JoinResult = { ok: true; room: RoomDetail } | { ok: false; code: string | null; text: string };

export async function tryJoin(api: ApiClient, id: number): Promise<JoinResult> {
  try {
    return { ok: true, room: await joinRoom(api, id) };
  } catch (e) {
    return { ok: false, code: errorCode(e), text: errorText(e, t('rooms.errors.join')) };
  }
}
