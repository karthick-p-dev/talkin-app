import { ApiClient } from './client';

export interface ConversationItem {
  id: number;
  otherUser: { id: number; username: string; displayName: string | null; country?: string | null; avatar?: { initials: string; color: string } | null } | null;
  lastMessage: { id: number; body: string; senderId: number; sentAt: string } | null;
  updatedAt: string;
  unreadCount?: number;
  sendLimit?: { remaining: number } | null;
}

export function listConversations(api: ApiClient) {
  return api.get<ConversationItem[]>('/api/conversations');
}

export interface ConversationPage {
  items: ConversationItem[];
  nextCursor: { updatedAt: string; id: number } | null;
}

export async function listConversationPage(api: ApiClient, cursor?: ConversationPage['nextCursor']): Promise<ConversationPage> {
  const q = cursor ? `&before=${encodeURIComponent(cursor.updatedAt)}&beforeId=${cursor.id}` : '';
  const r = await api.get<ConversationPage | ConversationItem[]>(`/api/conversations?paged=true${q}`);
  return Array.isArray(r) ? { items: r, nextCursor: null } : { items: r?.items ?? [], nextCursor: r?.nextCursor ?? null };
}

export const getConversation = (api: ApiClient, id: number) => api.get<ConversationItem>(`/api/conversations/${id}`);
export const listHiddenConversations = (api: ApiClient) =>
  api.get<ConversationItem[]>('/api/conversations?hidden=true').then((l) => (Array.isArray(l) ? l : []));
export const hideConversation = (api: ApiClient, id: number) => api.post<unknown>(`/api/conversations/${id}/hide`);
export const unhideConversation = (api: ApiClient, id: number) => api.post<unknown>(`/api/conversations/${id}/unhide`);

export interface ReplyView {
  id: number;
  senderId: number;
  senderName: string;
  body: string | null;
  deleted: boolean;
}

export type MessageStatus = 'sent' | 'delivered' | 'read';

export interface ChatMessage {
  id: number;
  body: string | null;
  senderId: number;
  sentAt: string;
  reactions?: { userId: number; kind: ReactionKind }[];
  clientId?: string | null;
  replyTo?: ReplyView | null;
  editedAt?: string | null;
  deleted?: boolean;
  status?: MessageStatus | null;
  canEdit?: boolean;
  canDelete?: boolean;
  senderName?: string;
  voice?: { url: string; durationMs: number } | null;
  image?: { url: string; width: number; height: number } | null;
  call?: { endReason: string; durationMs: number; outgoing: boolean } | null;
  original?: { body: string; lang: string | null } | null;
}

export type ReactionKind = 'heart' | 'laugh' | 'wow' | 'sad' | 'thumbs_up';

export interface MessageTranslation {
  translated: string;
  isTranslated: boolean;
}

export interface ListOptions {
  after?: number;
  before?: number;
  limit?: number;
}

export const listMessages = (api: ApiClient, conversationId: number, opts: ListOptions | number = {}) => {
  const o = typeof opts === 'number' ? { after: opts } : opts;
  const q = (['after', 'before', 'limit'] as const).filter((k) => o[k] != null).map((k) => `${k}=${o[k]}`);
  return api.get<ChatMessage[]>(`/api/conversations/${conversationId}/messages${q.length ? `?${q.join('&')}` : ''}`);
};
export const reactToMessage = (api: ApiClient, messageId: number, kind: ReactionKind) =>
  api.put<unknown>(`/api/messages/${messageId}/reaction`, { kind });
export const removeReaction = (api: ApiClient, messageId: number) =>
  api.delete<unknown>(`/api/messages/${messageId}/reaction`);
export const sendMessage = (api: ApiClient, conversationId: number, body: string, clientId?: string, replyToId?: number, original?: { body: string; lang: string }) =>
  api.post<ChatMessage>(`/api/conversations/${conversationId}/messages`, {
    body,
    ...(replyToId != null ? { replyToId } : {}),
    ...(clientId ? { clientId } : {}),
    ...(original ? { originalBody: original.body, originalLang: original.lang } : {}),
  });
export const editMessage = (api: ApiClient, messageId: number, body: string) => api.request<ChatMessage>('PATCH', `/api/messages/${messageId}`, { body });
export const deleteMessage = (api: ApiClient, messageId: number, scope: 'everyone' | 'me') =>
  api.delete<unknown>(`/api/messages/${messageId}?for=${scope}`);
export const markDelivered = (api: ApiClient, conversationId: number, upToId: number) =>
  api.post<unknown>(`/api/conversations/${conversationId}/delivered`, { upToId });
export const sendTyping = (api: ApiClient, conversationId: number, typing: boolean) =>
  api.post<unknown>(`/api/conversations/${conversationId}/typing`, { typing });
export interface Presence {
  online: boolean;
  lastSeenAt: string | null;
}
export const getPresence = (api: ApiClient, userId: number) => api.get<Presence>(`/api/users/${userId}/presence`);
export const getTranslation = (api: ApiClient, messageId: number, lang?: string | null) =>
  api.get<MessageTranslation>(`/api/messages/${messageId}/translation${lang ? `?lang=${encodeURIComponent(lang)}` : ''}`);
export const markRead = (api: ApiClient, conversationId: number, upToId?: number) =>
  api.post<unknown>(`/api/conversations/${conversationId}/read`, upToId != null ? { upToId } : undefined);

export interface UploadedAudio {
  id: string;
  url: string;
  durationMs: number;
}
export const sendVoiceMessage = (api: ApiClient, conversationId: number, voiceId: string, clientId?: string, replyToId?: number) =>
  api.post<ChatMessage>(`/api/conversations/${conversationId}/messages`, { voiceId, ...(replyToId != null ? { replyToId } : {}), ...(clientId ? { clientId } : {}) });

export const sendImageMessage = (api: ApiClient, conversationId: number, imageId: string, clientId?: string, replyToId?: number) =>
  api.post<ChatMessage>(`/api/conversations/${conversationId}/messages`, { imageId, ...(replyToId != null ? { replyToId } : {}), ...(clientId ? { clientId } : {}) });

export async function uploadAudio(api: ApiClient, uri: string, durationMs: number): Promise<UploadedAudio> {
  const form = new FormData();
  const blob = await (await fetch(uri)).blob();
  const ext = /\.(m4a|webm|ogg)$/i.exec(uri)?.[1] ?? (blob.type.includes('webm') ? 'webm' : 'm4a');
  form.append('file', blob as unknown as Blob, `voice.${ext}`);
  form.append('durationMs', String(durationMs));
  return api.upload<UploadedAudio>('/api/media/audio', form);
}
