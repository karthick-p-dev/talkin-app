import { ApiClient } from '../../api/client';
import { Profile, ProfileInput, saveMyProfile } from '../profile/profileApi';

export interface MyProfile extends Profile {
  username?: string;
  avatar?: { initials: string; color: string };
  followersCount?: number;
  followingCount?: number;
  likesCount?: number;
  visitorsCount?: number;
  interests?: string[] | null;
  email?: string | null;
  signInMethods?: string[] | null;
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

export const hibernateAccount = (api: ApiClient) => api.post('/api/users/me/hibernate');
export const deleteAccount = (api: ApiClient) => api.delete('/api/users/me');
export const sendFeedback = (api: ApiClient, text: string) => api.post('/api/feedback', { text });

// PUT /api/users/me replaces the whole profile, so resend the current values with the change.
export const updateMe = (api: ApiClient, me: MyProfile, patch: Partial<ProfileInput>) =>
  saveMyProfile(api, {
    displayName: me.displayName ?? '',
    country: me.country ?? '',
    nativeLang: me.nativeLang ?? '',
    learningLangs: me.learningLangs ?? [],
    interests: me.interests ?? [],
    intro: me.intro ?? '',
    ...patch,
  });
