import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';

const convs = [
  { id: 1, otherUser: { id: 2, username: 'maria', displayName: 'Maria Lopez' }, lastMessage: { id: 9, body: 'hola', senderId: 2, sentAt: '2020-01-01T10:00:00Z' }, updatedAt: '2020-01-01T10:00:00Z' },
];

function person(id: number, unread = 0) {
  return { id, displayName: `Person${id} X`, conversationId: id === 2 ? 1 : null, unreadCount: unread };
}

async function setup(initial: ReturnType<typeof person>[], limit = false) {
  let pins = [...initial];
  const calls: string[] = [];
  const fetchFn = jest.fn(async (url: string, init?: { method?: string; body?: string }) => {
    const path = url.replace('http://x', '');
    const m = init?.method ?? 'GET';
    calls.push(`${m} ${path}`);
    const ok = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    if (path === '/api/users/me') return ok({ id: 1, username: 'me', nativeLang: 'ta' });
    if (path === '/api/users/me/pins' && m === 'GET') return ok(pins);
    if (path === '/api/users/me/pins' && m === 'POST') {
      if (limit) return ok({ code: 'PIN_LIMIT', limit: 10 }, 409);
      const id = JSON.parse(init!.body!).userId;
      pins = [...pins, person(id)];
      return ok({});
    }
    if (path.startsWith('/api/users/me/pins/') && m === 'DELETE') {
      const id = Number(path.split('/').pop());
      pins = pins.filter((p) => p.id !== id);
      return new Response('', { status: 200 });
    }
    if (path.startsWith('/api/conversations?paged')) return ok({ items: convs, nextCursor: null });
    if (path.startsWith('/api/conversations?hidden')) return ok([]);
    if (path.startsWith('/api/users/presence')) return ok({});
    return ok([]);
  });
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  await fireEvent.press(await screen.findByLabelText('Chats'));
  await screen.findByText('Maria Lopez');
  return calls;
}

test('row hides when nobody is pinned', async () => {
  await setup([]);
  expect(screen.queryByTestId('pinned-row')).toBeNull();
});

test('long-press a chat row -> Pin puts the person in the top row', async () => {
  const calls = await setup([]);
  await fireEvent(screen.getByTestId('chat-row'), 'longPress');
  await fireEvent.press(await screen.findByLabelText('Pin'));
  expect(await screen.findByTestId('pinned-row')).toBeTruthy();
  expect(calls).toContain('POST /api/users/me/pins');
  expect(screen.getByLabelText('Pinned Person2 X')).toBeTruthy();
});

test('unpin from the row removes it', async () => {
  const calls = await setup([person(2)]);
  const item = await screen.findByTestId('pinned-item');
  await fireEvent(item, 'longPress');
  await fireEvent.press(await screen.findByLabelText('Unpin'));
  await waitFor(() => expect(screen.queryByTestId('pinned-row')).toBeNull());
  expect(calls).toContain('DELETE /api/users/me/pins/2');
});

test('unread dot shows on a pinned avatar', async () => {
  await setup([person(2, 3), person(5, 0)]);
  expect(await screen.findAllByTestId('pinned-item')).toHaveLength(2);
  expect(screen.getAllByTestId('pinned-unread')).toHaveLength(1);
});

test('pin limit refused -> note', async () => {
  await setup([], true);
  await fireEvent(screen.getByTestId('chat-row'), 'longPress');
  await fireEvent.press(await screen.findByLabelText('Pin'));
  expect(await screen.findByText('You can pin up to 10 people')).toBeTruthy();
});

test('pinned person stays when their chat is hidden', async () => {
  await setup([person(2)]);
  await fireEvent(screen.getAllByTestId('chat-row')[0], 'longPress');
  await fireEvent.press(await screen.findByLabelText('Hide chat'));
  await waitFor(() => expect(screen.queryByTestId('chat-row')).toBeNull());
  expect(screen.getByLabelText('Pinned Person2 X')).toBeTruthy();
});
