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
  gender?: string | null;
  online?: boolean;
  recentActive?: boolean;
  coverPhotos?: string[];
  coverPhotoTotal?: number;
}

export interface DiscoverFilters {
  gender?: string;
  lang?: string;
  country?: string;
  recentActive?: boolean;
  /** Same seed on every page keeps the shuffled order steady; a new seed gives a new mix. */
  seed?: number;
}

export const DISCOVER_PAGE_SIZE = 20;
export const newDiscoverSeed = () => Math.floor(Math.random() * 2147483647) + 1;

export function discoverPeople(api: ApiClient, filters: DiscoverFilters = {}, page = 0, limit = DISCOVER_PAGE_SIZE) {
  const q = new URLSearchParams();
  if (filters.gender) q.set('gender', filters.gender);
  if (filters.lang) q.set('lang', filters.lang);
  if (filters.country) q.set('country', filters.country);
  if (filters.recentActive) q.set('recentActive', 'true');
  if (filters.seed != null) q.set('seed', String(filters.seed));
  q.set('page', String(page));
  q.set('limit', String(limit));
  return api.get<Person[]>(`/api/users/discover?${q.toString()}`);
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
  age?: number | null;
  gender?: string | null;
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

export interface Avatar {
  initials: string;
  color: string;
}

export interface Review {
  id: number;
  reviewerId: number;
  reviewerName: string;
  reviewerAvatar?: Avatar;
  stars?: number | null;
  text: string;
  createdAt: string;
  updatedAt?: string;
  hidden?: boolean | null;
}

export interface OtherProfile {
  id: number;
  username: string;
  displayName: string | null;
  avatar?: Avatar;
  country?: string | null;
  nativeLang: string | null;
  learningLangs?: string[] | null;
  interests?: string[] | null;
  intro?: string | null;
  age?: number | null;
  gender?: string | null;
  followersCount?: number;
  followingCount?: number;
  isFollowing?: boolean;
  isBlockedByMe?: boolean;
  reviewCount?: number;
  averageStars?: number | null;
  canReview?: boolean;
  myReview?: Review | null;
  likesCount?: number;
  isLikedByMe?: boolean;
  canCall?: boolean;
  followsMe?: boolean;
  mutual?: boolean;
  momentCount?: number;
}

export interface FollowUser {
  id: number;
  username: string;
  displayName: string | null;
  avatar?: Avatar;
  country?: string | null;
  age?: number | null;
  gender?: string | null;
}

export const getUser = (api: ApiClient, id: number) => api.get<OtherProfile>(`/api/users/${id}`);
export const listReviews = (api: ApiClient, id: number, page = 0, size = 20) =>
  api.get<Review[]>(`/api/users/${id}/reviews?page=${page}&size=${size}`).then((l) => (Array.isArray(l) ? l : []));
export const putReview = (api: ApiClient, id: number, text: string) =>
  api.put<Review>(`/api/users/${id}/review`, { text });
const asUsers = (l: unknown) => (Array.isArray(l) ? (l as FollowUser[]).filter((u) => u && u.username) : []);
export const listFollowers = (api: ApiClient, id: number) =>
  api.get<FollowUser[]>(`/api/users/${id}/followers?size=100`).then(asUsers);
export const listFollowingOf = (api: ApiClient, id: number) =>
  api.get<FollowUser[]>(`/api/users/${id}/following?size=100`).then(asUsers);

export interface TimedUser {
  id: number;
  username: string;
  displayName: string | null;
  avatar?: Avatar;
  country?: string | null;
  age?: number | null;
  gender?: string | null;
  at?: string | null;
}

export interface LikeState {
  userId: number;
  isLikedByMe: boolean;
  likesCount: number;
}

export const likeUser = (api: ApiClient, id: number) => api.put<LikeState>(`/api/users/${id}/like`);
export const unlikeUser = (api: ApiClient, id: number) => api.delete<LikeState>(`/api/users/${id}/like`);
const asTimed = (l: unknown) => (Array.isArray(l) ? (l as TimedUser[]).filter((u) => u && u.username) : []);
export const listLikers = (api: ApiClient) => api.get<TimedUser[]>('/api/users/me/likes?size=100').then(asTimed);
export const listVisitors = (api: ApiClient) => api.get<TimedUser[]>('/api/users/me/visitors?size=100').then(asTimed);
export const listVisited = (api: ApiClient) => api.get<TimedUser[]>('/api/users/me/visited?size=100').then(asTimed);
export const hideReview = (api: ApiClient, reviewId: number) => api.put<unknown>(`/api/users/me/reviews/${reviewId}/hidden`);
export const unhideReview = (api: ApiClient, reviewId: number) => api.delete<unknown>(`/api/users/me/reviews/${reviewId}/hidden`);
export const deleteReview = (api: ApiClient, id: number) => api.delete<unknown>(`/api/users/${id}/review`);
