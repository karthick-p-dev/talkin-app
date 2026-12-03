import { ApiClient } from './client';

export interface Person {
  id: number;
  displayName: string | null;
  username: string;
  avatar: { initials: string; color: string };
  country: string | null;
  nativeLang: string | null;
  learningLangs: string[];
  intro: string | null;
  age?: number | null;
}

export function discoverPeople(api: ApiClient) {
  return api.get<Person[]>('/api/users/discover');
}

export function followUser(api: ApiClient, id: number) {
  return api.post<{ userId: number; following: boolean }>(`/api/users/${id}/follow`);
}

export function unfollowUser(api: ApiClient, id: number) {
  return api.delete<{ userId: number; following: boolean }>(`/api/users/${id}/follow`);
}

export function openChatWith(api: ApiClient, userId: number) {
  return api.post<{ id: number }>('/api/conversations', { userId });
}

export interface UserSummary {
  id: number;
  username: string;
  displayName: string | null;
}

export const searchUsers = (api: ApiClient, q: string) =>
  api.get<UserSummary[]>(`/api/users/search?q=${encodeURIComponent(q)}`);
export const blockUser = (api: ApiClient, id: number) => api.post<{ userId: number; blocked: boolean }>(`/api/users/${id}/block`);
export const reportUser = (api: ApiClient, id: number, reason: string) =>
  api.post<{ id: number }>(`/api/users/${id}/report`, { reason });
export const listFollowing = (api: ApiClient) =>
  api.get<Person[]>('/api/users/me/following').then((l) => (Array.isArray(l) ? l.filter((u) => u && u.username) : []));
export const listFollowingIds = (api: ApiClient) =>
  api.get<{ id: number }[]>('/api/users/me/following').then((l) => (Array.isArray(l) ? l.map((u) => u.id) : []));

export interface OtherProfile {
  id: number;
  username: string;
  displayName: string | null;
  avatar?: { initials: string; color: string };
  nativeLang: string | null;
}

export const getUser = (api: ApiClient, id: number) => api.get<OtherProfile>(`/api/users/${id}`);
