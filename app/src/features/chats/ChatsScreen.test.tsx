import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';
import { TABS } from '../../navigation/MainTabs';

const list = [
  { id: 1, otherUser: { id: 2, username: 'ana', displayName: 'Ana Lima' }, lastMessage: { id: 9, body: 'older', senderId: 2, sentAt: '2020-01-01T10:00:00Z' }, updatedAt: '2020-01-01T10:00:00Z', unreadCount: 3 },
  { id: 2, otherUser: { id: 3, username: 'bo', displayName: null }, lastMessage: { id: 10, body: 'newer', senderId: 3, sentAt: '2020-02-01T10:00:00Z' }, updatedAt: '2020-02-01T10:00:00Z' },
];

async function openChats(body: unknown) {
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const profile = { id: 1, username: 'me', nativeLang: 'ta' };
  const fetchFn = jest.fn(async (url: string) =>
    new Response(JSON.stringify(url.endsWith('/api/users/me') ? profile : body), { status: 200 }),
  ) as unknown as jest.Mock;
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  await fireEvent.press(await screen.findByLabelText('Chats'));
  return fetchFn;
}

test('tab bar has five tabs in order: Home, Moments, Party, Chats, Me, and no Search', async () => {
  await openChats([]);
  expect(screen.getAllByRole('tab').map((t) => t.props.accessibilityLabel)).toEqual(['Home', 'Moments', 'Party', 'Chats', 'Me']);
  expect(screen.queryByLabelText('Search')).toBeNull();
  expect(TABS.map((t) => t.key)).toEqual(['home', 'moments', 'rooms', 'chats', 'me']);
  expect(TABS[2]).toMatchObject({ icon: 'people-outline', activeIcon: 'people' });
});

test('chats list calls the API and shows rows newest first with badge', async () => {
  const fetchFn = await openChats(list);
  expect(await screen.findByText('newer')).toBeTruthy();
  expect(fetchFn.mock.calls.map((c) => c[0])).toContain('http://x/api/conversations?paged=true');
  const rows = screen.getAllByTestId('chat-row');
  expect(rows).toHaveLength(2);
  expect(screen.getAllByText(/newer|older/).map((n) => n.props.children)).toEqual(['newer', 'older']);
  expect(screen.getByText('Ana Lima')).toBeTruthy();
  expect(screen.getByText('bo')).toBeTruthy();
  expect(screen.getByText('AL')).toBeTruthy();
  expect(screen.getAllByTestId('unread-badge')).toHaveLength(1);
  expect(screen.getByText('3')).toBeTruthy();
});

test('empty list shows the empty state', async () => {
  await openChats([]);
  expect(await screen.findByText(/No chats yet/)).toBeTruthy();
});

test('chat rows show the flag and the search field filters by name', async () => {
  const withFlag = [{ ...list[0], otherUser: { ...list[0].otherUser, country: 'ES' } }, list[1]];
  await openChats(withFlag);
  expect(await screen.findByText('Ana Lima')).toBeTruthy();
  expect(screen.getByTestId('avatar-flag')).toBeTruthy();
  expect(screen.getByText('🇪🇸')).toBeTruthy();
  expect(screen.getAllByLabelText('Search chats')).toHaveLength(1);
  await fireEvent.press(screen.getByLabelText('Search chats'));
  await fireEvent.changeText(screen.getByLabelText('Chat search field'), 'bo');
  expect(screen.getAllByTestId('chat-row')).toHaveLength(1);
  expect(screen.queryByText('Ana Lima')).toBeNull();
});

test('unread flow: badge and tab dot show, opening marks read, badge clears on return', async () => {
  let unread = 1;
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const calls: string[] = [];
  const fetchFn = jest.fn(async (url: string, init?: { method?: string }) => {
    calls.push(`${init?.method ?? 'GET'} ${url}`);
    let body: unknown = [];
    if (url.endsWith('/api/users/me')) body = { id: 1, username: 'me', nativeLang: 'ta' };
    else if (url.endsWith('/api/conversations') || url.endsWith('/api/conversations?paged=true')) body = [{ ...list[0], unreadCount: unread }];
    else if (url.endsWith('/read')) unread = 0;
    return new Response(JSON.stringify(body), { status: 200 });
  });
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  await fireEvent.press(await screen.findByLabelText('Chats'));
  expect(await screen.findByTestId('unread-badge')).toBeTruthy();
  expect(await screen.findByTestId('tab-dot-chats')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('chat-row'));
  await waitFor(() => expect(calls).toContain('POST http://x/api/conversations/1/read'));
  await fireEvent.press(await screen.findByLabelText('Back'));
  expect(await screen.findByTestId('chat-row')).toBeTruthy();
  await waitFor(() => expect(screen.queryByTestId('unread-badge')).toBeNull());
  await waitFor(() => expect(screen.queryByTestId('tab-dot-chats')).toBeNull());
});
