import { ApiClient } from './client';

export interface ConversationItem {
  id: number;
  otherUser: { id: number; username: string; displayName: string | null } | null;
  lastMessage: { id: number; body: string; senderId: number; sentAt: string } | null;
  updatedAt: string;
  unreadCount?: number;
}

export function listConversations(api: ApiClient) {
  return api.get<ConversationItem[]>('/api/conversations');
}
