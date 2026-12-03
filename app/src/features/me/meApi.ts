import { ApiClient } from '../../api/client';
import { Profile } from '../profile/profileApi';

export interface MyProfile extends Profile {
  username?: string;
  avatar?: { initials: string; color: string };
  followersCount?: number;
  followingCount?: number;
  interests?: string[] | null;
}

export interface BlockedUser {
  id: number;
  username: string;
  displayName?: string | null;
}

export const getMe = (api: ApiClient) => api.get<MyProfile>('/api/users/me');
export const getBlocked = (api: ApiClient) => api.get<BlockedUser[]>('/api/users/me/blocked');

export function profileProgress(p: MyProfile): number {
  const done = [p.displayName, p.country, p.nativeLang, p.learningLangs?.length ? 'y' : '', p.intro].filter((v) => !!v).length;
  return Math.round((done / 5) * 100);
}
