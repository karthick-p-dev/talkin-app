import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';
import { publishNewMessage, publishPresence } from '../../realtime/presence';

const person = (id: number, name: string, country = 'JP') => ({ id, displayName: name, username: name.toLowerCase(), avatar: { initials: name.slice(0, 2).toUpperCase(), color: '#123456' }, country, nativeLang: 'ja', learningLangs: ['en'], intro: `Hi ${name}` });
const conv = (id: number, name: string, mins: number, extra: object = {}) => ({
  id,
  otherUser: { id: 100 + id, username: name.toLowerCase(), displayName: name, country: 'JP' },
  lastMessage: { id, body: `msg ${name}`, senderId: 100 + id, sentAt: new Date(2026, 0, 1, 10, mins).toISOString() },
  updatedAt: new Date(2026, 0, 1, 10, mins).toISOString(),
  ...extra,
});

interface Srv {
  convs: any[];
  hidden: any[];
  online: number[];
  calls: string[];
  pages?: (url: string) => unknown;
}

async function start(srv: Srv, tab?: string) {
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const fetchFn = jest.fn(async (url: string, init?: RequestInit) => {
    const path = url.replace('http://x', '');
    const m = init?.method ?? 'GET';
    srv.calls.push(`${m} ${path}`);
    const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
    if (path === '/api/users/me') return json({ id: 1, username: 'me', nativeLang: 'en' });
    if (path === '/api/users/discover') return json([person(2, 'Maria', 'ES')]);
    if (path === '/api/users/me/following') return json([person(2, 'Maria', 'ES')]);
    if (path.startsWith('/api/users/presence')) {
      const ids = (path.split('ids=')[1] ?? '').split(',').filter(Boolean).map(Number);
      return json(Object.fromEntries(ids.map((i) => [String(i), srv.online.includes(i)])));
    }
    if (path === '/api/conversations?hidden=true') return json(srv.hidden);
    const hide = path.match(/^\/api\/conversations\/(\d+)\/(hide|unhide)$/);
    if (hide && m === 'POST') {
      const id = Number(hide[1]);
      if (hide[2] === 'hide') {
        srv.hidden.push(srv.convs.find((c) => c.id === id));
        srv.convs = srv.convs.filter((c) => c.id !== id);
      } else {
        srv.convs.push(srv.hidden.find((c) => c.id === id));
        srv.hidden = srv.hidden.filter((c) => c.id !== id);
      }
      return new Response(null, { status: 204 });
    }
    if (path.startsWith('/api/conversations?paged=true')) {
      if (srv.pages) return json(srv.pages(path));
      return json({ items: srv.convs, nextCursor: null });
    }
    return json([]);
  }) as unknown as jest.Mock;
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  if (tab) await fireEvent.press(await screen.findByLabelText(tab));
}

test('Home card and story show the green dot for an online person, and it goes away on an offline event', async () => {
  const srv: Srv = { convs: [], hidden: [], online: [2], calls: [] };
  await start(srv);
  await waitFor(() => expect(screen.getAllByTestId('avatar-online')).toHaveLength(2));
  expect(srv.calls.filter((c) => c.startsWith('GET /api/users/presence?ids=2'))).not.toHaveLength(0);
  expect(screen.getByTestId('avatar-flag')).toBeTruthy();
  await act(async () => publishPresence(2, false));
  await waitFor(() => expect(screen.queryByTestId('avatar-online')).toBeNull());
  await act(async () => publishPresence(2, true));
  await waitFor(() => expect(screen.getAllByTestId('avatar-online')).toHaveLength(2));
});

test('Chats rows show the dot, the flag badge, and 99+ for big unread counts', async () => {
  const srv: Srv = { convs: [conv(1, 'Kenji', 5, { unreadCount: 250 }), conv(2, 'Ana', 1, { unreadCount: 7 })], hidden: [], online: [101], calls: [] };
  await start(srv, 'Chats');
  expect(await screen.findByText('99+')).toBeTruthy();
  expect(screen.getByText('7')).toBeTruthy();
  await waitFor(() => expect(screen.getAllByTestId('avatar-online')).toHaveLength(1));
  expect(screen.getAllByTestId('avatar-flag')).toHaveLength(2);
  expect(srv.calls.filter((c) => c.startsWith('GET /api/users/presence?ids=')).length).toBeGreaterThan(0);
});

test('long-press hides a chat, Hidden chats (1) opens the list, Unhide brings it back', async () => {
  const srv: Srv = { convs: [conv(1, 'Kenji', 5), conv(2, 'Ana', 1)], hidden: [], online: [], calls: [] };
  await start(srv, 'Chats');
  const rows = await screen.findAllByTestId('chat-row');
  await fireEvent(rows[0], 'longPress');
  await fireEvent.press(await screen.findByLabelText('Hide chat'));
  await waitFor(() => expect(screen.queryByText('Kenji')).toBeNull());
  expect(srv.calls).toContain('POST /api/conversations/1/hide');
  await fireEvent.press(await screen.findByLabelText('Hidden chats (1)'));
  expect(await screen.findByText('Kenji')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Unhide Kenji'));
  await waitFor(() => expect(srv.calls).toContain('POST /api/conversations/1/unhide'));
  await fireEvent.press(await screen.findByLabelText('Back to chats'));
  expect(await screen.findByText('Kenji')).toBeTruthy();
  expect(screen.queryByLabelText(/Hidden chats \(/)).toBeNull();
});

test('a hidden chat comes back when its person sends a message', async () => {
  const srv: Srv = { convs: [conv(2, 'Ana', 1)], hidden: [conv(1, 'Kenji', 5)], online: [], calls: [] };
  await start(srv, 'Chats');
  expect(await screen.findByLabelText('Hidden chats (1)')).toBeTruthy();
  srv.convs.push(srv.hidden.pop());
  await act(async () => publishNewMessage());
  expect(await screen.findByText('Kenji')).toBeTruthy();
  await waitFor(() => expect(screen.queryByLabelText(/Hidden chats \(/)).toBeNull());
});

test('Chats loads 20 first, then the rest when the list is scrolled to the end', async () => {
  const all = Array.from({ length: 25 }, (_, i) => conv(i + 1, `Person${String(i + 1).padStart(2, '0')}`, 59 - i));
  const srv: Srv = {
    convs: [], hidden: [], online: [], calls: [],
    pages: (path) => (path.includes('before=') ? { items: all.slice(20), nextCursor: null } : { items: all.slice(0, 20), nextCursor: { updatedAt: all[19].updatedAt, id: all[19].id } }),
  };
  await start(srv, 'Chats');
  await waitFor(() => expect(screen.getAllByTestId('chat-row')).toHaveLength(20));
  await fireEvent(screen.getByTestId('chats-list'), 'endReached');
  await waitFor(() => expect(srv.calls.some((c) => c.includes('paged=true&before='))).toBe(true));
  await waitFor(() => expect(screen.getByTestId('chats-list').props.data).toHaveLength(25));
});
