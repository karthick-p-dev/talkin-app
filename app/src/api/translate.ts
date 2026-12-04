import { ApiClient, ApiError } from './client';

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

export type TranslateFailure = 'limit' | 'unavailable';
export const failureOf = (e: unknown): TranslateFailure =>
  e instanceof ApiError && e.status === 429 ? 'limit' : 'unavailable';

export const MIN_CHARS = 2;
export const limitOf = (e: unknown): number | undefined => {
  const n = e instanceof ApiError ? (e.body as { limit?: unknown } | null)?.limit : undefined;
  return typeof n === 'number' ? n : undefined;
};
