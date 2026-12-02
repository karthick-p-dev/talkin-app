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
