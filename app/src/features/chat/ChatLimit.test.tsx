import { act, fireEvent, render, screen } from '@testing-library/react-native';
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

async function openChat(remaining: number | null, serverCap = remaining) {
  const srv = { msgs: [] as any[], left: serverCap, limit: remaining };
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
  const fetchFn = jest.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(init.body as string) : undefined;
    if (url.endsWith('/api/users/me')) return json({ id: 1, username: 'me', nativeLang: 'en', autoTranslate: false });
    if (url.endsWith('/api/conversations?paged=true')) return json(convs);
    if (url.endsWith('/api/conversations/7')) return json({ ...convs[0], sendLimit: srv.limit == null ? null : { remaining: srv.limit } });
    if (url.endsWith('/api/users/2')) return json({ id: 2, username: 'maria', displayName: 'Maria Lima', nativeLang: 'es' });
    if (url.endsWith('/api/users/2/presence')) return json({ online: true, lastSeenAt: null });
    if (url.includes('/conversations/7/messages') && method === 'POST') {
      if (srv.left != null && srv.left <= 0) return json({ code: 'WAITING_FOR_REPLY', limit: 5 }, 403);
      if (srv.left != null) srv.left -= 1;
      const m = { id: 90 + srv.msgs.length, body: body.body, senderId: 1, sentAt: new Date().toISOString(), clientId: body.clientId, status: 'sent' };
      srv.msgs.push(m);
      return json(m, 201);
    }
    if (url.includes('/conversations/7/messages')) {
      const after = /after=(\d+)/.exec(url)?.[1];
      return json(after ? srv.msgs.filter((m) => m.id > Number(after)) : srv.msgs);
    }
    if (url.endsWith('/delivered') || url.endsWith('/read') || url.endsWith('/typing')) return new Response(null, { status: 204 });
    return json({}, 404);
  }) as unknown as jest.Mock;
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  await fireEvent.press(await screen.findByLabelText('Chats'));
  await fireEvent.press(await screen.findByText('Maria Lima'));
  return srv;
}

const say = async (t: string) => {
  await fireEvent.changeText(screen.getByLabelText('Message'), t);
  await fireEvent.press(screen.getByLabelText('Send'));
};

test('note counts down 3, 2, 1 then the composer is replaced by Wait for Maria to reply', async () => {
  await openChat(3);
  expect(await screen.findByText('You can send 3 more messages until Maria replies')).toBeTruthy();
  await say('a');
  expect(await screen.findByText('You can send 2 more messages until Maria replies')).toBeTruthy();
  await say('b');
  expect(await screen.findByText('You can send 1 more message until Maria replies')).toBeTruthy();
  await say('c');
  expect(await screen.findByText('Wait for Maria to reply')).toBeTruthy();
  expect(screen.queryByLabelText('Message')).toBeNull();
  expect(screen.queryByLabelText('Send')).toBeNull();
  expect(screen.queryByTestId('limit-note')).toBeNull();
});

test('her reply over the socket lifts the limit at once', async () => {
  const srv = await openChat(1);
  await say('a');
  expect(await screen.findByText('Wait for Maria to reply')).toBeTruthy();
  srv.msgs.push({ id: 200, body: 'hola', senderId: 2, sentAt: new Date().toISOString() });
  await act(async () => handlers.onEvent({ type: 'message.new', conversationId: 7, actorId: 2, data: {} }));
  expect(await screen.findByLabelText('Message')).toBeTruthy();
  expect(screen.queryByText('Wait for Maria to reply')).toBeNull();
  expect(screen.queryByTestId('limit-note')).toBeNull();
});

test('a WAITING_FOR_REPLY error shows the wait note and no failed bubble', async () => {
  const srv = await openChat(2, 0);
  expect(await screen.findByText('You can send 2 more messages until Maria replies')).toBeTruthy();
  await say('late');
  expect(await screen.findByText('Wait for Maria to reply')).toBeTruthy();
  expect(screen.queryByLabelText('Message: late')).toBeNull();
  expect(screen.queryByText('Failed')).toBeNull();
  expect(srv.msgs).toHaveLength(0);
});

test('no limit: no note and the composer stays', async () => {
  await openChat(null);
  expect(await screen.findByLabelText('Message')).toBeTruthy();
  await say('hi');
  expect(await screen.findByLabelText('Message: hi')).toBeTruthy();
  expect(screen.queryByTestId('limit-note')).toBeNull();
});

test('a follow-back lifts the limit on the next event', async () => {
  const srv = await openChat(2);
  expect(await screen.findByTestId('limit-note')).toBeTruthy();
  srv.limit = null;
  await act(async () => handlers.onEvent({ type: 'follow.new', conversationId: 7, actorId: 2, data: {} }));
  await act(async () => handlers.onPoll(5));
  expect(screen.queryByTestId('limit-note')).toBeNull();
});
