import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';

const conv = (id: number, uid: number, username: string, displayName: string) => ({
  id,
  otherUser: { id: uid, username, displayName },
  lastMessage: { id: id * 10, body: `hi ${displayName}`, senderId: uid, sentAt: '2020-01-01T10:00:00Z' },
  updatedAt: `2020-01-0${id}T10:00:00Z`,
});

async function setup() {
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const calls: string[] = [];
  const fetchFn = jest.fn(async (url: string, init?: { method?: string }) => {
    calls.push(`${init?.method ?? 'GET'} ${url}`);
    let body: unknown = [];
    if (url.endsWith('/api/users/me')) body = { id: 1, username: 'me', nativeLang: 'ta' };
    else if (url.includes('/api/conversations?paged=true')) body = [conv(1, 2, 'fri1', 'Friend 1'), conv(2, 3, 'fri10', 'Friend 10'), conv(3, 4, 'bo', 'Bo')];
    else if (url.includes('/api/users/search?q=zara')) body = [{ id: 9, username: 'zara', displayName: 'Zara Ali' }];
    else if (url.endsWith('/api/users/9')) body = { id: 9, username: 'zara', displayName: 'Zara Ali', country: 'IN', nativeLang: 'hi' };
    else if (url.endsWith('/api/conversations') && init?.method === 'POST') body = { id: 50 };
    return new Response(JSON.stringify(body), { status: 200 });
  });
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  await fireEvent.press(await screen.findByLabelText('Chats'));
  return calls;
}

test('chats header has two icons and no search bar; search filters and cancels', async () => {
  await setup();
  expect(await screen.findByText('Friend 1')).toBeTruthy();
  expect(screen.queryByLabelText('Chat search field')).toBeNull();
  expect(screen.getByLabelText('New chat')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Search chats'));
  await fireEvent.changeText(screen.getByLabelText('Chat search field'), 'fri 1');
  expect(screen.getByText('No chats found')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Chat search field'), 'fri1');
  expect(screen.getAllByTestId('chat-row')).toHaveLength(2);
  await fireEvent.changeText(screen.getByLabelText('Chat search field'), 'nobody');
  expect(screen.getByText('No chats found')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Cancel'));
  expect(screen.getAllByTestId('chat-row')).toHaveLength(3);
  expect(screen.queryByLabelText('Chat search field')).toBeNull();
});

test('add-person sheet finds a user and opens the chat', async () => {
  const calls = await setup();
  await screen.findByText('Friend 1');
  await fireEvent.press(screen.getByLabelText('New chat'));
  await fireEvent.changeText(screen.getByLabelText('Username'), 'nobody123');
  expect(await screen.findByText('No one found')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Username'), 'zara');
  expect(await screen.findByText('Zara Ali')).toBeTruthy();
  expect(screen.getByText('@zara')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Chat with Zara Ali'));
  await waitFor(() => expect(calls).toContain('POST http://x/api/conversations'));
  await waitFor(() => expect(screen.queryByTestId('new-chat-sheet')).toBeNull());
});
