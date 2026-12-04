import { ApiError } from '../../api/client';
import { ChatMessage } from '../../api/chats';
import { canDeleteNow, canEditNow, ChatStore, PAGE } from './chatStore';
import { lastSeenLabel } from './chatText';
import { isReplySwipe } from './SwipeToReply';

const iso = (agoMs = 0) => new Date(Date.now() - agoMs).toISOString();
const msg = (id: number, over: Partial<ChatMessage> = {}): ChatMessage => ({ id, body: `m${id}`, senderId: 2, sentAt: iso(), ...over });

class FakeApi {
  server: ChatMessage[] = [];
  calls: { method: string; path: string; body?: any }[] = [];
  failSend = false;
  failWith: ApiError | null = null;
  nextId = 100;
  async request(method: string, path: string, body?: any) {
    this.calls.push({ method, path, body });
    if (this.failWith) throw this.failWith;
    if (method === 'PATCH') {
      const id = Number(/messages\/(\d+)/.exec(path)![1]);
      const m = { ...this.server.find((x) => x.id === id)!, body: body.body, editedAt: iso() };
      this.server = this.server.map((x) => (x.id === id ? m : x));
      return m;
    }
    return undefined;
  }
  async get(path: string) {
    this.calls.push({ method: 'GET', path });
    if (path.includes('/presence')) return { online: true, lastSeenAt: null };
    const q = new URLSearchParams(path.split('?')[1] ?? '');
    const after = q.get('after');
    const before = q.get('before');
    const limit = Number(q.get('limit') ?? PAGE);
    let l = this.server;
    if (after != null) return l.filter((m) => m.id > Number(after));
    if (before != null) l = l.filter((m) => m.id < Number(before));
    return l.slice(-limit);
  }
  async post(path: string, body: any) {
    this.calls.push({ method: 'POST', path, body });
    if (this.failSend) throw new Error('offline');
    const dup = this.server.find((m) => m.clientId && m.clientId === body.clientId);
    if (dup) return dup;
    const m: ChatMessage = { id: this.nextId++, body: body.body, senderId: 1, sentAt: iso(), clientId: body.clientId, status: 'sent', canEdit: true, canDelete: true };
    this.server.push(m);
    return m;
  }
  async delete(path: string) {
    this.calls.push({ method: 'DELETE', path });
    if (this.failWith) throw this.failWith;
    return undefined;
  }
}

async function open(initial: ChatMessage[] = []) {
  const api = new FakeApi();
  api.server = initial;
  const store = new ChatStore(api as any, 7, () => 1, 2);
  await store.load();
  return { api, store };
}

test('load takes the newest page and knows when more exist', async () => {
  const many = Array.from({ length: PAGE }, (_, i) => msg(i + 1));
  const { store } = await open(many);
  expect(store.getState().messages).toHaveLength(PAGE);
  expect(store.getState().hasMore).toBe(true);
  const { store: small } = await open([msg(1)]);
  expect(small.getState().hasMore).toBe(false);
});

test('older pages load 30 at a time with before=<oldest id>', async () => {
  const many = Array.from({ length: 70 }, (_, i) => msg(i + 1));
  const { api, store } = await open(many);
  expect(store.getState().messages[0].id).toBe(41);
  await store.loadOlder();
  expect(api.calls.some((c) => c.path.endsWith('?before=41&limit=30'))).toBe(true);
  expect(store.getState().messages[0].id).toBe(11);
  await store.loadOlder();
  expect(store.getState().messages[0].id).toBe(1);
  expect(store.getState().messages).toHaveLength(70);
  expect(store.getState().hasMore).toBe(false);
});

test('send shows a pending message with a clientId, then the server copy replaces it', async () => {
  const { api, store } = await open();
  const p = store.send('hello', null);
  expect(store.getState().pending).toHaveLength(1);
  expect(store.getState().pending[0].state).toBe('sending');
  await p;
  const post = api.calls.find((c) => c.method === 'POST')!;
  expect(post.body.clientId).toBe(store.getState().messages[0].clientId);
  expect(store.getState().pending).toHaveLength(0);
  expect(store.getState().messages.map((m) => m.body)).toEqual(['hello']);
});

test('a reply sends replyToId and keeps the quote while pending', async () => {
  const { api, store } = await open([msg(1, { senderName: 'Maria' })]);
  const p = store.send('yes', store.getState().messages[0]);
  expect(store.getState().pending[0].replyTo).toMatchObject({ id: 1, senderName: 'Maria', body: 'm1' });
  await p;
  expect(api.calls.find((c) => c.method === 'POST')!.body.replyToId).toBe(1);
});

test('failed send stays as failed; retry reuses the clientId and does not double send', async () => {
  const { api, store } = await open();
  api.failSend = true;
  await store.send('hi', null);
  const [p] = store.getState().pending;
  expect(p.state).toBe('failed');
  api.failSend = false;
  await store.retry(p.clientId);
  expect(store.getState().pending).toHaveLength(0);
  expect(store.getState().messages).toHaveLength(1);
  const ids = api.calls.filter((c) => c.method === 'POST').map((c) => c.body.clientId);
  expect(ids).toEqual([p.clientId, p.clientId]);
  await store.retry(p.clientId);
  expect(api.server).toHaveLength(1);
});

test('a sync that already holds the message drops the pending copy by clientId', async () => {
  const { api, store } = await open();
  api.failSend = true;
  await store.send('hi', null);
  const cid = store.getState().pending[0].clientId;
  api.server.push(msg(50, { senderId: 1, clientId: cid }));
  await store.sync(false);
  expect(store.getState().pending).toHaveLength(0);
  expect(store.getState().messages.map((m) => m.id)).toEqual([50]);
});

test('edit replaces the text and sets editedAt', async () => {
  const { store } = await open([msg(1, { senderId: 1, canEdit: true, canDelete: true })]);
  expect(await store.edit(store.getState().messages[0], 'fixed')).toBe(true);
  expect(store.getState().messages[0]).toMatchObject({ body: 'fixed', editedAt: expect.any(String) });
});

test('edit after the window: 403 clears the flags and shows a message', async () => {
  const { api, store } = await open([msg(1, { senderId: 1, canEdit: true, canDelete: true })]);
  api.failWith = new ApiError(403, { code: 'EDIT_WINDOW_CLOSED' });
  expect(await store.edit(store.getState().messages[0], 'x')).toBe(false);
  expect(store.getState().messages[0].canEdit).toBe(false);
  expect(store.getState().error).toMatch(/3 minutes/);
});

test('delete for everyone keeps a deleted placeholder; delete for me removes it', async () => {
  const { api, store } = await open([msg(1, { senderId: 1, canDelete: true }), msg(2)]);
  await store.remove(store.getState().messages[0], 'everyone');
  expect(api.calls.some((c) => c.method === 'DELETE' && c.path === '/api/messages/1?for=everyone')).toBe(true);
  expect(store.getState().messages[0]).toMatchObject({ id: 1, deleted: true, body: null });
  await store.remove(store.getState().messages[1], 'me');
  expect(api.calls.some((c) => c.path === '/api/messages/2?for=me')).toBe(true);
  expect(store.getState().messages.map((m) => m.id)).toEqual([1]);
});

test('events apply in order: new message, then its edit, then its delete', async () => {
  const { api, store } = await open([msg(1)]);
  api.server.push(msg(2));
  store.applyEvent({ type: 'message.new', conversationId: 7, data: { messageId: 2 } });
  await store.sync(false);
  expect(store.getState().messages.map((m) => m.id)).toEqual([1, 2]);
  api.server[1] = { ...api.server[1], body: 'edited', editedAt: iso() };
  store.applyEvent({ type: 'message.edited', conversationId: 7, data: { messageId: 2 } });
  await store.sync(true);
  expect(store.getState().messages[1]).toMatchObject({ body: 'edited' });
  api.server[1] = { ...api.server[1], body: null, deleted: true };
  store.applyEvent({ type: 'message.deleted', conversationId: 7, data: { messageId: 2 } });
  await store.sync(true);
  expect(store.getState().messages[1].deleted).toBe(true);
});

test('an edit event that arrives before the new-message sync still ends in the final state', async () => {
  const { api, store } = await open([msg(1)]);
  api.server.push(msg(2, { body: 'final', editedAt: iso() }));
  store.applyEvent({ type: 'message.edited', conversationId: 7, data: { messageId: 2 } });
  store.applyEvent({ type: 'message.new', conversationId: 7, data: { messageId: 2 } });
  await store.sync(true);
  await new Promise((r) => setTimeout(r, 0));
  expect(store.getState().messages.map((m) => m.body)).toEqual(['m1', 'final']);
});

test('events for another chat are ignored', async () => {
  const { api, store } = await open([msg(1)]);
  const before = api.calls.length;
  store.applyEvent({ type: 'message.new', conversationId: 99, data: {} });
  await store.sync(false).catch(() => {});
  expect(api.calls.length - before).toBeLessThanOrEqual(1);
  store.applyEvent({ type: 'typing', conversationId: 99, data: { userId: 2, typing: true } });
  expect(store.getState().typing).toBe(false);
});

test('typing from the other person shows and expires after 5 s; my own typing is ignored', async () => {
  jest.useFakeTimers();
  const { store } = await open();
  store.applyEvent({ type: 'typing', conversationId: 7, data: { userId: 1, typing: true } });
  expect(store.getState().typing).toBe(false);
  store.applyEvent({ type: 'typing', conversationId: 7, data: { userId: 2, typing: true } });
  expect(store.getState().typing).toBe(true);
  jest.advanceTimersByTime(5001);
  expect(store.getState().typing).toBe(false);
  store.applyEvent({ type: 'typing', conversationId: 7, data: { userId: 2, typing: true } });
  store.applyEvent({ type: 'typing', conversationId: 7, data: { userId: 2, typing: false } });
  expect(store.getState().typing).toBe(false);
  store.close();
  jest.useRealTimers();
});

test('presence event for the other person reloads presence', async () => {
  const { api, store } = await open();
  const before = api.calls.filter((c) => c.path.includes('/presence')).length;
  store.applyEvent({ type: 'presence', data: { userId: 2, online: false } });
  store.applyEvent({ type: 'presence', data: { userId: 5, online: false } });
  await Promise.resolve();
  expect(api.calls.filter((c) => c.path.includes('/presence')).length - before).toBe(1);
});

test('edit and delete-for-everyone windows close after 3 minutes', () => {
  const fresh = msg(1, { canEdit: true, canDelete: true });
  const old = msg(2, { canEdit: true, canDelete: true, sentAt: iso(3 * 60 * 1000 + 1000) });
  expect(canEditNow(fresh) && canDeleteNow(fresh)).toBe(true);
  expect(canEditNow(old) || canDeleteNow(old)).toBe(false);
  expect(canEditNow(msg(3, { canEdit: false }))).toBe(false);
});

test('last seen wording', () => {
  const now = Date.parse('2026-12-03T10:00:00Z');
  const ago = (s: number) => new Date(now - s * 1000).toISOString();
  expect(lastSeenLabel(ago(5), now)).toBe('last seen just now');
  expect(lastSeenLabel(ago(300), now)).toBe('last seen 5m ago');
  expect(lastSeenLabel(ago(3 * 3600), now)).toBe('last seen 3h ago');
  expect(lastSeenLabel(ago(30 * 3600), now)).toBe('last seen yesterday');
});

test('swipe right far enough replies; short or sideways does not', () => {
  expect(isReplySwipe(70, 5)).toBe(true);
  expect(isReplySwipe(20, 0)).toBe(false);
  expect(isReplySwipe(80, 60)).toBe(false);
});

test('an event before the first page loads does not stop later live updates', async () => {
  const api = new FakeApi();
  api.server = [msg(1)];
  const store = new ChatStore(api as any, 7, () => 1, 2);
  // the socket connects and an event arrives while load() is still waiting
  const loading = store.load();
  store.applyEvent({ type: 'call.state', conversationId: 7, data: {} } as any);
  store.applyEvent({ type: 'message.new', conversationId: 7, data: {} } as any);
  await loading;
  await new Promise((r) => setTimeout(r, 0));
  // later messages still arrive live
  api.server.push(msg(2), msg(3));
  await store.applyEvent({ type: 'message.new', conversationId: 7, data: {} } as any);
  await new Promise((r) => setTimeout(r, 0));
  await store.sync(false);
  expect(store.getState().messages.map((m) => m.id)).toEqual([1, 2, 3]);
  api.server.push(msg(4));
  store.applyEvent({ type: 'message.new', conversationId: 7, data: {} } as any);
  await new Promise((r) => setTimeout(r, 10));
  expect(store.getState().messages.map((m) => m.id)).toEqual([1, 2, 3, 4]);
});

test('a sync asked for during load runs once the page is in', async () => {
  const api = new FakeApi();
  api.server = [msg(1)];
  const store = new ChatStore(api as any, 7, () => 1, 2);
  const loading = store.load();
  api.server.push(msg(2));
  void store.sync(true);
  await loading;
  await new Promise((r) => setTimeout(r, 10));
  expect(store.getState().messages.map((m) => m.id)).toEqual([1, 2]);
});
