import { ApiClient, ApiError } from '../../api/client';
import { errorText } from '../../api/rooms';
import { t } from '../../i18n';
import {
  ChatMessage,
  deleteMessage,
  editMessage,
  getConversation,
  getPresence,
  listMessages,
  Presence,
  ReplyView,
  sendMessage,
  sendImageMessage,
  sendVoiceMessage,
  uploadAudio,
} from '../../api/chats';
import { ChatSocketEvent } from '../../realtime';
import { uploadPhoto } from '../moments/photos';

export const PAGE = 30;
export const WINDOW_MS = 3 * 60 * 1000;
const TYPING_TTL_MS = 5000;

export interface Pending {
  clientId: string;
  body: string;
  replyTo: ReplyView | null;
  replyToId?: number;
  state: 'sending' | 'failed';
  sentAt: string;
  voice?: { uri: string; durationMs: number; voiceId?: string };
  image?: { uri: string; width: number; height: number; imageId?: string };
  original?: { body: string; lang: string };
}

export interface ChatState {
  loaded: boolean;
  failed: boolean;
  messages: ChatMessage[];
  pending: Pending[];
  hasMore: boolean;
  typing: boolean;
  presence: Presence | null;
  error: string | null;
  sendLimit: number | null;
}

const byOrder = (a: ChatMessage, b: ChatMessage) => a.id - b.id;

let counter = 0;
export const newClientId = () =>
  `c${Date.now().toString(36)}-${(counter++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const canEditNow = (m: ChatMessage, now = Date.now()) =>
  !!m.canEdit && !m.deleted && now - new Date(m.sentAt).getTime() < WINDOW_MS;
export const canDeleteNow = (m: ChatMessage, now = Date.now()) =>
  !!m.canDelete && !m.deleted && now - new Date(m.sentAt).getTime() < WINDOW_MS;

// State of one open chat. Server messages are kept by id; my unsent ones wait in `pending` under their clientId.
export class ChatStore {
  private state: ChatState = {
    loaded: false,
    failed: false,
    messages: [],
    pending: [],
    hasMore: false,
    typing: false,
    presence: null,
    error: null,
    sendLimit: null,
  };
  private listeners = new Set<() => void>();
  private syncing: Promise<void> | null = null;
  private again = false;
  private syncAfterLoad: 'new' | 'full' | null = null;
  private typingTimer: ReturnType<typeof setTimeout> | null = null;
  private olderBusy = false;
  private closed = false;
  // Recorded loudness per voice note I sent, so my own wave shows my voice, not a hash.
  readonly levels = new Map<string, number[]>();

  constructor(private api: ApiClient, readonly conversationId: number, private myId: () => number | null, private otherId?: number) {}

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  getState = () => this.state;
  close() {
    this.closed = true;
    if (this.typingTimer) clearTimeout(this.typingTimer);
  }

  private set(patch: Partial<ChatState>) {
    if (this.closed) return;
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((f) => f());
  }

  get lastId() {
    return this.state.messages.reduce((a, m) => Math.max(a, m.id), 0);
  }
  get oldestId() {
    return this.state.messages.length ? this.state.messages[0].id : 0;
  }

  // Server copy wins for known ids. A pending send is dropped once its clientId shows up.
  private merge(fresh: ChatMessage[]) {
    if (fresh.length === 0) return;
    const map = new Map(this.state.messages.map((m) => [m.id, m]));
    fresh.forEach((m) => map.set(m.id, m));
    const messages = [...map.values()].sort(byOrder);
    const seen = new Set(fresh.map((m) => m.clientId).filter(Boolean));
    const pending = this.state.pending.filter((p) => !seen.has(p.clientId));
    const mine = this.myId();
    const lifted = this.state.sendLimit != null && mine != null && fresh.some((m) => m.senderId !== mine);
    this.set({
      messages,
      pending: pending.length === this.state.pending.length ? this.state.pending : pending,
      ...(lifted ? { sendLimit: null } : {}),
    });
  }

  async load() {
    try {
      const msgs = await listMessages(this.api, this.conversationId, { limit: PAGE });
      this.set({ loaded: true, failed: false, messages: msgs.slice().sort(byOrder), hasMore: msgs.length >= PAGE });
      // Events that came in while the first page was loading.
      const queued = this.syncAfterLoad;
      this.syncAfterLoad = null;
      if (queued) void this.sync(queued === 'full');
    } catch {
      this.set({ failed: true });
    }
    void this.loadPresence();
    void this.loadLimit();
  }

  async loadLimit() {
    try {
      const c = await getConversation(this.api, this.conversationId);
      const left = c?.sendLimit?.remaining;
      this.set({ sendLimit: typeof left === 'number' ? left : null });
    } catch {
      // no note shown; the server still enforces the limit
    }
  }

  async loadOlder() {
    if (this.olderBusy || !this.state.hasMore || !this.state.loaded) return;
    this.olderBusy = true;
    try {
      const older = await listMessages(this.api, this.conversationId, { before: this.oldestId, limit: PAGE });
      this.set({ hasMore: older.length >= PAGE });
      this.merge(older);
    } catch {
      // the next scroll to the top tries again
    } finally {
      this.olderBusy = false;
    }
  }

  async loadPresence() {
    if (this.otherId == null) return;
    try {
      this.set({ presence: await getPresence(this.api, this.otherId) });
    } catch {
      // header just shows no status
    }
  }

  // One fetch at a time: newer ids first, then the latest page so edits, deletes, ticks and reactions show up.
  sync(full = true): Promise<void> {
    // Before the first page is in, remember the request and run it once load() finishes.
    // Returning here (and not inside the async body) matters: an async body that returns at once
    // runs its `finally` before `this.syncing` is assigned, which used to leave `syncing` set for ever
    // and silently stopped every later live update in this chat.
    if (!this.state.loaded) {
      if (full) this.syncAfterLoad = 'full';
      else if (!this.syncAfterLoad) this.syncAfterLoad = 'new';
      return Promise.resolve();
    }
    if (this.syncing) {
      this.again = this.again || full;
      return this.syncing;
    }
    this.syncing = (async () => {
      try {
        await Promise.resolve();
        const fresh = await listMessages(this.api, this.conversationId, { after: this.lastId });
        this.merge(fresh);
        if (full) {
          const latest = await listMessages(this.api, this.conversationId, { limit: PAGE });
          this.merge(latest);
        }
      } catch {
        // offline: the next event or poll tries again
      } finally {
        this.syncing = null;
        if (this.again) {
          this.again = false;
          await this.sync(true);
        }
      }
    })();
    return this.syncing;
  }

  applyEvent(e: ChatSocketEvent) {
    const mine = this.myId();
    if (e.type === 'presence') {
      if (this.otherId != null && Number(e.data?.userId) === this.otherId) void this.loadPresence();
      return;
    }
    if (e.conversationId != null && e.conversationId !== this.conversationId) return;
    if (e.type === 'typing') {
      if (Number(e.data?.userId) === mine) return;
      const on = !!e.data?.typing;
      if (this.typingTimer) clearTimeout(this.typingTimer);
      this.typingTimer = on ? setTimeout(() => this.set({ typing: false }), TYPING_TTL_MS) : null;
      this.set({ typing: on });
      return;
    }
    if (e.type === 'message.new') {
      this.set({ typing: false });
      if (this.state.sendLimit != null && mine != null && e.actorId != null && e.actorId !== mine) this.set({ sendLimit: null });
      void this.sync(false);
      return;
    }
    if (this.state.sendLimit != null) void this.loadLimit();
    void this.sync(true);
  }

  poll(n: number) {
    void this.sync(n % 2 === 0);
    if (n % 5 === 0) void this.loadPresence();
    if (n % 5 === 0 && this.state.sendLimit != null) void this.loadLimit();
  }

  send(body: string, reply: ChatMessage | null, clientId = newClientId(), original?: { body: string; lang: string }) {
    const replyTo: ReplyView | null = reply
      ? { id: reply.id, senderId: reply.senderId, senderName: reply.senderName ?? '', body: reply.body, deleted: !!reply.deleted }
      : null;
    const p: Pending = { clientId, body, replyTo, replyToId: reply?.id, state: 'sending', sentAt: new Date().toISOString(), ...(original ? { original } : {}) };
    this.set({ pending: [...this.state.pending, p], error: null });
    return this.post(p);
  }

  sendVoice(rec: { uri: string; durationMs: number; levels: number[] }, reply: ChatMessage | null, clientId = newClientId()) {
    const replyTo: ReplyView | null = reply
      ? { id: reply.id, senderId: reply.senderId, senderName: reply.senderName ?? '', body: reply.body, deleted: !!reply.deleted }
      : null;
    if (rec.levels.length) this.levels.set(clientId, rec.levels);
    const ms = Math.min(120000, Math.max(1000, rec.durationMs));
    const p: Pending = { clientId, body: '', replyTo, replyToId: reply?.id, state: 'sending', sentAt: new Date().toISOString(), voice: { uri: rec.uri, durationMs: ms } };
    this.set({ pending: [...this.state.pending, p], error: null });
    return this.post(p);
  }

  sendImage(img: { uri: string; width: number; height: number }, reply: ChatMessage | null, clientId = newClientId()) {
    const replyTo: ReplyView | null = reply
      ? { id: reply.id, senderId: reply.senderId, senderName: reply.senderName ?? '', body: reply.body, deleted: !!reply.deleted }
      : null;
    const p: Pending = { clientId, body: '', replyTo, replyToId: reply?.id, state: 'sending', sentAt: new Date().toISOString(), image: img };
    this.set({ pending: [...this.state.pending, p], error: null });
    return this.post(p);
  }

  retry(clientId: string) {
    const p = this.state.pending.find((x) => x.clientId === clientId);
    if (!p || p.state === 'sending') return Promise.resolve();
    this.setPending(clientId, 'sending');
    return this.post(p);
  }

  private setPending(clientId: string, state: Pending['state']) {
    this.set({ pending: this.state.pending.map((p) => (p.clientId === clientId ? { ...p, state } : p)) });
  }

  private async post(p: Pending) {
    try {
      let sent: ChatMessage;
      if (p.voice) {
        let voiceId = p.voice.voiceId;
        if (!voiceId) {
          voiceId = (await uploadAudio(this.api, p.voice.uri, p.voice.durationMs)).id;
          const kept = { ...p.voice, voiceId };
          this.set({ pending: this.state.pending.map((x) => (x.clientId === p.clientId ? { ...x, voice: kept } : x)) });
        }
        sent = await sendVoiceMessage(this.api, this.conversationId, voiceId, p.clientId, p.replyToId);
      } else if (p.image) {
        let imageId = p.image.imageId;
        if (!imageId) {
          imageId = (await uploadPhoto(this.api, p.image.uri, () => {})).id;
          const kept = { ...p.image, imageId };
          this.set({ pending: this.state.pending.map((x) => (x.clientId === p.clientId ? { ...x, image: kept } : x)) });
        }
        sent = await sendImageMessage(this.api, this.conversationId, imageId, p.clientId, p.replyToId);
      } else {
        sent = await sendMessage(this.api, this.conversationId, p.body, p.clientId, p.replyToId, p.original);
      }
      this.merge([sent]);
      const left = this.state.sendLimit;
      this.set({ pending: this.state.pending.filter((x) => x.clientId !== p.clientId), ...(left != null ? { sendLimit: Math.max(0, left - 1) } : {}) });
    } catch (e) {
      if (e instanceof ApiError && e.status === 403 && (e.body as { code?: string } | null)?.code === 'WAITING_FOR_REPLY') {
        this.set({ pending: this.state.pending.filter((x) => x.clientId !== p.clientId), sendLimit: 0 });
        return;
      }
      this.setPending(p.clientId, 'failed');
    }
  }

  dropPending(clientId: string) {
    this.set({ pending: this.state.pending.filter((p) => p.clientId !== clientId) });
  }

  async edit(m: ChatMessage, body: string): Promise<boolean> {
    try {
      this.merge([await editMessage(this.api, m.id, body)]);
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) {
        this.merge([{ ...m, canEdit: false, canDelete: false }]);
        this.set({ error: t('chat.error.editWindow') });
      } else {
        this.set({ error: errorText(e, t('chat.error.editFailed')) });
      }
      return false;
    }
  }

  async remove(m: ChatMessage, scope: 'everyone' | 'me'): Promise<boolean> {
    try {
      await deleteMessage(this.api, m.id, scope);
      if (scope === 'me') {
        this.set({ messages: this.state.messages.filter((x) => x.id !== m.id) });
      } else {
        this.merge([{ ...m, body: null, deleted: true, canEdit: false, canDelete: false }]);
      }
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) {
        this.merge([{ ...m, canEdit: false, canDelete: false }]);
        this.set({ error: t('chat.error.deleteWindow') });
      } else {
        this.set({ error: errorText(e, t('chat.error.deleteFailed')) });
      }
      return false;
    }
  }

  patch(m: ChatMessage) {
    this.merge([m]);
  }
}
