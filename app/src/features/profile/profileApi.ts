import { ApiClient } from '../../api/client';

export type LastSeenVisibility = 'everyone' | 'following' | 'nobody';

export interface Profile {
  id?: number;
  nativeLang?: string | null;
  displayName?: string | null;
  learningLangs?: string[] | null;
  country?: string | null;
  intro?: string | null;
  interests?: string[] | null;
  username?: string;
  gender?: string | null;
  birthYear?: number | null;
  age?: number | null;
  appLanguage?: string | null;
  translateTo?: string | null;
  autoTranslate?: boolean;
  showReadReceipts?: boolean;
  lastSeenVisibility?: LastSeenVisibility;
  canChangeGender?: boolean;
  canChangeBirthYear?: boolean;
  canChangeCountry?: boolean;
  detectedCountry?: string | null;
  detectedRegion?: string | null;
}

export interface ProfileInput {
  displayName: string;
  country: string;
  nativeLang: string;
  learningLangs: string[];
  interests: string[];
  intro: string;
  gender?: string;
  birthYear?: number;
  appLanguage?: string;
  translateTo?: string;
  autoTranslate?: boolean;
  showReadReceipts?: boolean;
  lastSeenVisibility?: LastSeenVisibility;
}

export const getMyProfile = (api: ApiClient) => api.get<Profile>('/api/users/me');
export const saveMyProfile = (api: ApiClient, input: ProfileInput) => api.put<Profile>('/api/users/me', input);
export const needsProfileSetup = (p: Profile) => !p.nativeLang;
