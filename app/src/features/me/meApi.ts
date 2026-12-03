import { ApiClient } from '../../api/client';
import { Profile } from '../profile/profileApi';

export interface MyProfile extends Profile {
  username?: string;
  avatar?: { initials: string; color: string };
  followersCount?: number;
  followingCount?: number;
  likesCount?: number;
  visitorsCount?: number;
  interests?: string[] | null;
}

export interface BlockedUser {
  id: number;
  username: string;
  displayName?: string | null;
}

export const getMe = (api: ApiClient) => api.get<MyProfile>('/api/users/me');
export const getBlocked = (api: ApiClient) => api.get<BlockedUser[]>('/api/users/me/blocked');

const CHECKS: { label: string; done: (p: MyProfile) => boolean }[] = [
  { label: 'Add name', done: (p) => !!p.displayName },
  { label: 'Add country', done: (p) => !!p.country },
  { label: 'Add languages', done: (p) => !!p.nativeLang && !!p.learningLangs?.length },
  { label: 'Add interests', done: (p) => !!p.interests?.length },
  { label: 'Add intro', done: (p) => !!p.intro },
];

export const missingProfileItems = (p: MyProfile) => CHECKS.filter((c) => !c.done(p)).map((c) => c.label);

export function profileProgress(p: MyProfile): number {
  return Math.round(((CHECKS.length - missingProfileItems(p).length) / CHECKS.length) * 100);
}

export const finishStep = (p: MyProfile): 1 | 2 => (!p.displayName || !p.country ? 1 : 2);
