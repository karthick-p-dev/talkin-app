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

export const COMMENT_MAX = 300;
export interface MomentComment {
  id: number;
  momentId: number;
  author: MomentAuthor;
  text: string;
  replyTo?: { id: number; authorName: string } | null;
  likeCount: number;
  likedByMe: boolean;
  mine: boolean;
  canDelete: boolean;
  createdAt: string;
}
export interface CommentPage {
  items: MomentComment[];
  nextCursor: string | null;
}
export const listComments = (api: ApiClient, id: number, cursor: string | null) =>
  api.get<CommentPage>(`/api/moments/${id}/comments${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`);
export const addComment = (api: ApiClient, id: number, text: string, replyToId?: number | null) =>
  api.post<MomentComment>(`/api/moments/${id}/comments`, { text, replyToId: replyToId ?? null });
export const deleteComment = (api: ApiClient, id: number) => api.delete<unknown>(`/api/comments/${id}`);
export const likeComment = (api: ApiClient, id: number, like: boolean) =>
  (like ? api.post<{ likeCount: number; likedByMe: boolean }>(`/api/comments/${id}/like`) : api.delete<{ likeCount: number; likedByMe: boolean }>(`/api/comments/${id}/like`));
export const reportComment = (api: ApiClient, id: number, reason: string) => api.post<unknown>(`/api/comments/${id}/report`, { reason });

export const listUserMoments = (api: ApiClient, userId: number, cursor: string | null) =>
  api.get<MomentPage>(`/api/users/${userId}/moments${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`);
