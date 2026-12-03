import { ApiClient } from './client';

export interface MomentAuthor {
  id: number;
  displayName: string | null;
  username: string;
  avatar?: { initials: string; color: string } | null;
  country?: string | null;
  gender?: string | null;
  age?: number | null;
  online?: boolean;
}
export interface MomentPhoto {
  id: string;
  url: string;
  width: number;
  height: number;
}
export interface Moment {
  id: number;
  author: MomentAuthor;
  text: string;
  photos: MomentPhoto[];
  lang?: string | null;
  likeCount: number;
  likedByMe: boolean;
  commentCount: number;
  commentsOff: boolean;
  mine: boolean;
  createdAt: string;
}
export interface MomentPage {
  items: Moment[];
  nextCursor: string | null;
}
export type MomentTab = 'for_you' | 'following' | 'lang';
export const REPORT_REASONS = ['spam', 'rude', 'sexual', 'hate', 'other'] as const;
export const MOMENT_MAX = 500;
export const MAX_PHOTOS = 4;

export function listMoments(api: ApiClient, tab: MomentTab, cursor: string | null, seed: number) {
  const q = new URLSearchParams({ tab, seed: String(seed) });
  if (cursor) q.set('cursor', cursor);
  return api.get<MomentPage>(`/api/moments?${q.toString()}`);
}
export const createMoment = (api: ApiClient, text: string, mediaIds: string[]) => api.post<Moment>('/api/moments', { text, mediaIds });
export const deleteMoment = (api: ApiClient, id: number) => api.delete<unknown>(`/api/moments/${id}`);
export const setCommentsOff = (api: ApiClient, id: number, commentsOff: boolean) => api.request<Moment>('PATCH', `/api/moments/${id}`, { commentsOff });
export const likeMoment = (api: ApiClient, id: number, like: boolean) =>
  (like ? api.post<{ likeCount: number; likedByMe: boolean }>(`/api/moments/${id}/like`) : api.delete<{ likeCount: number; likedByMe: boolean }>(`/api/moments/${id}/like`));
export const reportMoment = (api: ApiClient, id: number, reason: string) => api.post<unknown>(`/api/moments/${id}/report`, { reason });

export interface UploadedPhoto {
  id: string;
  url: string;
  width: number;
  height: number;
}
