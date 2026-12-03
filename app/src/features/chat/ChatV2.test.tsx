import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';

let handlers: any = null;
jest.mock('../../realtime', () => ({
  startRealtime: (_api: unknown, h: unknown) => {
    handlers = h;
    return () => {
      handlers = null;
    };
  },
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));

const convs = [{ id: 7, otherUser: { id: 2, username: 'maria', displayName: 'Maria Lima' }, lastMessage: null, updatedAt: '2020-01-01T10:00:00Z' }];
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const MIN = 60 * 1000;

interface Srv {
  msgs: any[];
  presence: { online: boolean; lastSeenAt: string | null };
  down: boolean;
}

async function openChat(initial: any[], presence: Srv['presence'] = { online: true, lastSeenAt: null }) {
  const srv: Srv = { msgs: [...initial], presence, down: false };
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
  const none = () => new Response(null, { status: 204 });
  const fetchFn = jest.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(init.body as string) : undefined;
    if (url.endsWith('/api/users/me')) return json({ id: 1, username: 'me', nativeLang: 'en', autoTranslate: false });
    if (url.endsWith('/api/conversations?paged=true')) return json(convs);
    if (url.endsWith('/api/users/2')) return json({ id: 2, username: 'maria', displayName: 'Maria Lima', nativeLang: 'es' });
    if (url.endsWith('/api/users/2/presence')) return json(srv.presence);
    if (srv.down && url.includes('/conversations/7/messages')) throw new TypeError('offline');
    if (url.includes('/conversations/7/messages') && method === 'POST') {
      const m = { id: 90 + srv.msgs.length, body: body.body, senderId: 1, sentAt: new Date().toISOString(), clientId: body.clientId, status: 'sent', canEdit: true, canDelete: true, replyTo: body.replyToId ? { id: body.replyToId, senderId: 2, senderName: 'Maria Lima', body: srv.msgs.find((x) => x.id === body.replyToId)?.body ?? null, deleted: false } : null };
      srv.msgs.push(m);
      return json(m, 201);
    }
    if (url.includes('/conversations/7/messages')) {
      const after = /after=(\d+)/.exec(url)?.[1];
      return json(after ? srv.msgs.filter((m) => m.id > Number(after)) : srv.msgs);
    }
    if (method === 'PATCH') {
      const id = Number(/messages\/(\d+)/.exec(url)![1]);
      srv.msgs = srv.msgs.map((m) => (m.id === id ? { ...m, body: body.body, editedAt: new Date().toISOString() } : m));
      return json(srv.msgs.find((m) => m.id === id));
    }
    if (method === 'DELETE' && url.includes('for=everyone')) {
      const id = Number(/messages\/(\d+)/.exec(url)![1]);
      srv.msgs = srv.msgs.map((m) => (m.id === id ? { ...m, body: null, deleted: true } : m));
      return none();
    }
    if (method === 'DELETE' && url.includes('for=me')) return none();
    if (url.endsWith('/delivered') || url.endsWith('/read') || url.endsWith('/typing')) return none();
    return json({}, 404);
  }) as unknown as jest.Mock;
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  await fireEvent.press(await screen.findByLabelText('Chats'));
  await fireEvent.press(await screen.findByText('Maria Lima'));
  const calls = (m: string, part: string) => fetchFn.mock.calls.filter((c) => (c[1]?.method ?? 'GET') === m && String(c[0]).includes(part));
  return { srv, fetchFn, calls };
}

const longPress = async (text: string) => fireEvent(await screen.findByLabelText(`Message: ${text}`), 'longPress');

test('menu: reactions row on top, then Reply, Copy, Edit, Delete on my fresh message', async () => {
  await openChat([{ id: 1, body: 'mine', senderId: 1, sentAt: ago(10000), canEdit: true, canDelete: true, status: 'sent' }]);
  await longPress('mine');
  expect(screen.getByTestId('reaction-bar')).toBeTruthy();
  ['Reply', 'Copy', 'Edit', 'Delete'].forEach((l) => expect(screen.getByLabelText(l)).toBeTruthy());
});

test('menu has no Edit on their message or on my message older than 3 minutes', async () => {
  await openChat([
    { id: 1, body: 'theirs', senderId: 2, sentAt: ago(10000) },
    { id: 2, body: 'old mine', senderId: 1, sentAt: ago(4 * MIN), canEdit: true, canDelete: true, status: 'read' },
  ]);
  await longPress('theirs');
  expect(screen.queryByLabelText('Edit')).toBeNull();
  expect(screen.getByLabelText('Reply')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Close menu'));
  await longPress('old mine');
  expect(screen.queryByLabelText('Edit')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Delete'));
  expect(screen.getByLabelText('Delete for me')).toBeTruthy();
  expect(screen.queryByLabelText('Delete for everyone')).toBeNull();
});

test('reply: bar above the composer, send carries replyToId, bubble shows the quote, tap quote scrolls', async () => {
  const { calls } = await openChat([{ id: 1, body: 'vanakkam', senderId: 2, senderName: 'Maria Lima', sentAt: ago(10000) }]);
  await longPress('vanakkam');
  await fireEvent.press(screen.getByLabelText('Reply'));
  expect(screen.getByTestId('reply-bar')).toBeTruthy();
  expect(screen.getByText('Replying to Maria Lima')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Message'), 'hello back');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByText('hello back')).toBeTruthy();
  expect(screen.queryByTestId('reply-bar')).toBeNull();
  expect(JSON.parse(calls('POST', '/messages')[0][1].body).replyToId).toBe(1);
  expect(await screen.findByTestId('bubble-quote')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('bubble-quote'));
  expect(screen.queryByTestId('toast')).toBeNull();
});

test('tapping a quote of a message that is not loaded says Message not loaded', async () => {
  await openChat([{ id: 5, body: 'answer', senderId: 2, sentAt: ago(10000), replyTo: { id: 1, senderId: 1, senderName: 'You', body: 'way back', deleted: false } }]);
  await fireEvent.press(await screen.findByTestId('bubble-quote'));
  expect(await screen.findByText('Message not loaded')).toBeTruthy();
});

test('cancel reply removes the bar', async () => {
  await openChat([{ id: 1, body: 'x1', senderId: 2, sentAt: ago(1000) }]);
  await longPress('x1');
  await fireEvent.press(screen.getByLabelText('Reply'));
  await fireEvent.press(screen.getByLabelText('Cancel reply'));
  expect(screen.queryByTestId('reply-bar')).toBeNull();
});

test('edit: composer fills with the text, shows Editing, saves with PATCH and the bubble says edited', async () => {
  const { calls } = await openChat([{ id: 1, body: 'typo', senderId: 1, sentAt: ago(10000), canEdit: true, canDelete: true, status: 'sent' }]);
  await longPress('typo');
  await fireEvent.press(screen.getByLabelText('Edit'));
  expect(screen.getByText('Editing')).toBeTruthy();
  expect(screen.getByLabelText('Message').props.value).toBe('typo');
  await fireEvent.changeText(screen.getByLabelText('Message'), 'fixed');
  await fireEvent.press(screen.getByLabelText('Save edit'));
  expect(await screen.findByLabelText('Message: fixed')).toBeTruthy();
  expect(screen.getByText('edited')).toBeTruthy();
  expect(JSON.parse(calls('PATCH', '/api/messages/1')[0][1].body)).toEqual({ body: 'fixed' });
  expect(screen.queryByText('Editing')).toBeNull();
  expect(screen.getByLabelText('Message').props.value).toBe('');
});

test('cancel edit clears the composer and sends nothing', async () => {
  const { calls } = await openChat([{ id: 1, body: 'keep', senderId: 1, sentAt: ago(10000), canEdit: true, canDelete: true, status: 'sent' }]);
  await longPress('keep');
  await fireEvent.press(screen.getByLabelText('Edit'));
  await fireEvent.press(screen.getByLabelText('Cancel edit'));
  expect(screen.queryByText('Editing')).toBeNull();
  expect(screen.getByLabelText('Message').props.value).toBe('');
  expect(calls('PATCH', '/api/messages').length).toBe(0);
});

test('delete for everyone: sheet offers both, bubble becomes This message was deleted', async () => {
  const { calls } = await openChat([{ id: 1, body: 'oops', senderId: 1, sentAt: ago(10000), canEdit: true, canDelete: true, status: 'sent' }]);
  await longPress('oops');
  await fireEvent.press(screen.getByLabelText('Delete'));
  expect(screen.getByLabelText('Delete for everyone')).toBeTruthy();
  expect(screen.getByLabelText('Delete for me')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Delete for everyone'));
  expect(await screen.findByText('This message was deleted')).toBeTruthy();
  expect(calls('DELETE', '/api/messages/1?for=everyone').length).toBe(1);
  expect(screen.queryByText('oops')).toBeNull();
});

test('delete for me removes the message from my list only', async () => {
  const { calls } = await openChat([{ id: 1, body: 'bye', senderId: 2, sentAt: ago(10000) }, { id: 2, body: 'stay', senderId: 2, sentAt: ago(9000) }]);
  await longPress('bye');
  await fireEvent.press(screen.getByLabelText('Delete'));
  expect(screen.queryByLabelText('Delete for everyone')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Delete for me'));
  await waitFor(() => expect(screen.queryByLabelText('Message: bye')).toBeNull());
  expect(screen.getByLabelText('Message: stay')).toBeTruthy();
  expect(calls('DELETE', '/api/messages/1?for=me').length).toBe(1);
});

test('a deleted message from the other person shows the placeholder and offers only Delete', async () => {
  await openChat([{ id: 1, body: null, deleted: true, senderId: 2, sentAt: ago(10000) }]);
  expect(await screen.findByText('This message was deleted')).toBeTruthy();
  await longPress('This message was deleted');
  expect(screen.queryByLabelText('Reply')).toBeNull();
  expect(screen.queryByTestId('reaction-bar')).toBeNull();
  expect(screen.getByLabelText('Delete')).toBeTruthy();
});

test('ticks on my messages: sent, delivered, read; none on theirs', async () => {
  await openChat([
    { id: 1, body: 'a', senderId: 1, sentAt: ago(9000), status: 'sent' },
    { id: 2, body: 'b', senderId: 1, sentAt: ago(8000), status: 'delivered' },
    { id: 3, body: 'c', senderId: 1, sentAt: ago(7000), status: 'read' },
    { id: 4, body: 'd', senderId: 2, sentAt: ago(6000) },
  ]);
  await screen.findByLabelText('Message: d');
  expect(screen.getAllByTestId('tick-sent')).toHaveLength(1);
  expect(screen.getAllByTestId('tick-delivered')).toHaveLength(1);
  expect(screen.getAllByTestId('tick-read')).toHaveLength(1);
  expect(screen.getAllByTestId('icon-checkmark-done')).toHaveLength(2);
});

test('delivered is posted when their message arrives, read while the chat is on screen', async () => {
  const { calls } = await openChat([{ id: 4, body: 'hola', senderId: 2, sentAt: ago(6000) }]);
  await screen.findByLabelText('Message: hola');
  await waitFor(() => expect(calls('POST', '/delivered').length).toBe(1));
  expect(JSON.parse(calls('POST', '/delivered')[0][1].body)).toEqual({ upToId: 4 });
  await waitFor(() => expect(calls('POST', '/read').length).toBe(1));
  expect(JSON.parse(calls('POST', '/read')[0][1].body)).toEqual({ upToId: 4 });
});

test('a message pushed over the socket shows at once and is marked delivered', async () => {
  const { srv, calls } = await openChat([{ id: 1, body: 'first', senderId: 2, sentAt: ago(6000) }]);
  await screen.findByLabelText('Message: first');
  srv.msgs.push({ id: 2, body: 'pushed', senderId: 2, sentAt: new Date().toISOString() });
  await act(async () => {
    handlers.onEvent({ type: 'message.new', conversationId: 7, data: { messageId: 2 } });
  });
  expect(await screen.findByLabelText('Message: pushed')).toBeTruthy();
  await waitFor(() => expect(JSON.parse(calls('POST', '/delivered').at(-1)![1].body)).toEqual({ upToId: 2 }));
});

test('their read receipt turns my ticks blue after the event', async () => {
  const { srv } = await openChat([{ id: 1, body: 'mine', senderId: 1, sentAt: ago(6000), status: 'delivered' }]);
  await screen.findByTestId('tick-delivered');
  srv.msgs[0] = { ...srv.msgs[0], status: 'read' };
  await act(async () => {
    handlers.onEvent({ type: 'receipt.read', conversationId: 7, data: { userId: 2, upToId: 1 } });
  });
  expect(await screen.findByTestId('tick-read')).toBeTruthy();
});

test('header shows Maria is typing... then goes back; then online', async () => {
  await openChat([], { online: true, lastSeenAt: null });
  expect(await screen.findByText('online')).toBeTruthy();
  await act(async () => {
    handlers.onEvent({ type: 'typing', conversationId: 7, data: { userId: 2, typing: true } });
  });
  expect(screen.getByText('Maria is typing...')).toBeTruthy();
  await act(async () => {
    handlers.onEvent({ type: 'typing', conversationId: 7, data: { userId: 2, typing: false } });
  });
  expect(screen.queryByText('Maria is typing...')).toBeNull();
  expect(screen.getByText('online')).toBeTruthy();
});

test('header shows last seen when offline', async () => {
  await openChat([], { online: false, lastSeenAt: new Date(Date.now() - 5 * MIN).toISOString() });
  expect(await screen.findByText('last seen 5m ago')).toBeTruthy();
});

test('presence event refreshes the header to last seen just now', async () => {
  const { srv } = await openChat([], { online: true, lastSeenAt: null });
  await screen.findByText('online');
  srv.presence = { online: false, lastSeenAt: new Date().toISOString() };
  await act(async () => {
    handlers.onEvent({ type: 'presence', data: { userId: 2, online: false } });
  });
  expect(await screen.findByText('last seen just now')).toBeTruthy();
});

test('typing in the composer tells the server', async () => {
  const { calls } = await openChat([]);
  await screen.findByText('online');
  await fireEvent.changeText(screen.getByLabelText('Message'), 'h');
  await waitFor(() => expect(calls('POST', '/typing').length).toBe(1));
  expect(JSON.parse(calls('POST', '/typing')[0][1].body)).toEqual({ typing: true });
});

test('offline send shows a red failed tick; tapping it retries and the message is sent once', async () => {
  const { srv, calls } = await openChat([{ id: 1, body: 'earlier', senderId: 2, sentAt: ago(6000) }]);
  await screen.findByLabelText('Message: earlier');
  let fail = true;
  const original = srv.msgs.push.bind(srv.msgs);
  srv.msgs.push = ((...a: any[]) => {
    if (fail) throw new TypeError('offline');
    return original(...a);
  }) as any;
  await fireEvent.changeText(screen.getByLabelText('Message'), 'will fail');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByTestId('tick-failed')).toBeTruthy();
  expect(screen.getByText('will fail')).toBeTruthy();
  fail = false;
  await fireEvent.press(screen.getByTestId('tick-failed'));
  await waitFor(() => expect(screen.queryByTestId('tick-failed')).toBeNull());
  expect(await screen.findByTestId('tick-sent')).toBeTruthy();
  const posts = calls('POST', '/conversations/7/messages');
  expect(posts).toHaveLength(2);
  expect(JSON.parse(posts[0][1].body).clientId).toBe(JSON.parse(posts[1][1].body).clientId);
  expect(srv.msgs.filter((m) => m.body === 'will fail')).toHaveLength(1);
});

test('copy puts the text on the clipboard', async () => {
  const Clipboard = require('expo-clipboard');
  await openChat([{ id: 1, body: 'copy me', senderId: 2, sentAt: ago(1000) }]);
  await longPress('copy me');
  await fireEvent.press(screen.getByLabelText('Copy'));
  expect(Clipboard.setStringAsync).toHaveBeenCalledWith('copy me');
  expect(screen.queryByTestId('message-menu')).toBeNull();
});

test('every bubble shows its send time, mine and theirs', async () => {
  const at = '2026-12-03T14:05:00Z';
  await openChat([
    { id: 1, body: 'mine', senderId: 1, sentAt: at, canEdit: false, canDelete: false, status: 'read' },
    { id: 2, body: 'theirs', senderId: 2, sentAt: at },
  ]);
  await screen.findByText('theirs');
  const want = new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  expect(screen.getAllByTestId('bubble-time').map((n) => n.props.children)).toEqual([want, want]);
});

test('chat header avatar shows the green online dot only while online', async () => {
  await openChat([{ id: 1, body: 'hi', senderId: 2, sentAt: new Date().toISOString() }], { online: true, lastSeenAt: null });
  expect(await screen.findByTestId('avatar-online')).toBeTruthy();
});

test('no green dot when the person is offline', async () => {
  await openChat([{ id: 1, body: 'hi', senderId: 2, sentAt: new Date().toISOString() }], { online: false, lastSeenAt: new Date().toISOString() });
  await screen.findByText(/last seen/);
  expect(screen.queryByTestId('avatar-online')).toBeNull();
});
