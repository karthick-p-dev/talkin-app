import { t } from '../i18n';
import { ApiClient, ApiError } from './client';

export const PIN_LIMIT = 10;
export const pinLimitNote = () => t('pins.limitNote', { count: PIN_LIMIT });

export interface PinnedPerson {
  id: number;
  displayName: string | null;
  avatar?: { initials: string; color: string } | null;
  country?: string | null;
  online?: boolean;
  conversationId: number | null;
  unreadCount: number;
}

export const listPins = (api: ApiClient) =>
  api.get<PinnedPerson[]>('/api/users/me/pins').then((l) => (Array.isArray(l) ? l : []));
export const unpinUser = (api: ApiClient, userId: number) => api.delete<unknown>(`/api/users/me/pins/${userId}`);

// Resolves to 'limit' when the server refuses the 11th pin.
export async function pinUser(api: ApiClient, userId: number): Promise<'ok' | 'limit'> {
  try {
    await api.post<unknown>('/api/users/me/pins', { userId });
    return 'ok';
  } catch (e) {
    if (e instanceof ApiError && e.status === 409) return 'limit';
    throw e;
  }
}

// Chats and profile screens share pin changes through this tiny bus.
const listeners = new Set<() => void>();
export const publishPinsChanged = () => listeners.forEach((l) => l());
export function onPinsChanged(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
