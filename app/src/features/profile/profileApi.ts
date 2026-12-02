import { ApiClient } from '../../api/client';

export interface Profile {
  id?: number;
  nativeLang?: string | null;
  displayName?: string | null;
  learningLangs?: string[] | null;
  country?: string | null;
  intro?: string | null;
}

export interface ProfileInput {
  displayName: string;
  country: string;
  nativeLang: string;
  learningLangs: string[];
  interests: string[];
  intro: string;
}

export const getMyProfile = (api: ApiClient) => api.get<Profile>('/api/users/me');
export const saveMyProfile = (api: ApiClient, input: ProfileInput) => api.put<Profile>('/api/users/me', input);
export const needsProfileSetup = (p: Profile) => !p.nativeLang;
