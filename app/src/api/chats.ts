import { ApiClient } from './client';

export interface ConversationItem {
  id: number;
  otherUser: { id: number; username: string; displayName: string | null; country?: string | null; avatar?: { initials: string; color: string } | null } | null;
  lastMessage: { id: number; body: string; senderId: number; sentAt: string } | null;
  updatedAt: string;
  unreadCount?: number;
}

export function listConversations(api: ApiClient) {
  return api.get<ConversationItem[]>('/api/conversations');
}

export interface ChatMessage {
  id: number;
  body: string;
  senderId: number;
  sentAt: string;
  reactions?: { userId: number; kind: ReactionKind }[];
}

export type ReactionKind = 'heart' | 'laugh' | 'wow' | 'sad' | 'thumbs_up';

export interface MessageTranslation {
  translated: string;
  isTranslated: boolean;
}

export const listMessages = (api: ApiClient, conversationId: number, after?: number) =>
  api.get<ChatMessage[]>(`/api/conversations/${conversationId}/messages${after != null ? `?after=${after}` : ''}`);
export const reactToMessage = (api: ApiClient, messageId: number, kind: ReactionKind) =>
  api.put<unknown>(`/api/messages/${messageId}/reaction`, { kind });
export const removeReaction = (api: ApiClient, messageId: number) =>
  api.delete<unknown>(`/api/messages/${messageId}/reaction`);
export const sendMessage = (api: ApiClient, conversationId: number, body: string) =>
  api.post<ChatMessage>(`/api/conversations/${conversationId}/messages`, { body });
export const getTranslation = (api: ApiClient, messageId: number, lang?: string | null) =>
  api.get<MessageTranslation>(`/api/messages/${messageId}/translation${lang ? `?lang=${encodeURIComponent(lang)}` : ''}`);
export const markRead = (api: ApiClient, conversationId: number) =>
  api.post<unknown>(`/api/conversations/${conversationId}/read`);
