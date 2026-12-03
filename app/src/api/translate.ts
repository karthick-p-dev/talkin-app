import { ApiClient } from './client';

export interface TextTranslation {
  translated: string;
  isTranslated: boolean;
  reason?: string | null;
}

export interface TranslationUsage {
  usedToday: number;
  limit: number;
}

export const translateText = (api: ApiClient, text: string, lang: string) =>
  api.post<TextTranslation>('/api/translate', { text, lang });

export const getTranslationUsage = (api: ApiClient) => api.get<TranslationUsage>('/api/users/me/translation-usage');
