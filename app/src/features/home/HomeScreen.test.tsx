import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';

const ana = { id: 2, displayName: 'Ana Lima', username: 'ana', avatar: { initials: 'AL', color: '#123456' }, country: 'BR', age: 29, nativeLang: 'pt', learningLangs: ['en'], intro: 'Hello there' };

async function openHome(opts: { discover?: unknown; discoverStatus?: number; postStatus?: number; following?: unknown } = {}) {
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const profile = { id: 1, username: 'me', nativeLang: 'ta' };
  const fetchFn = jest.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/api/users/me')) return new Response(JSON.stringify(profile));
    if (/\/api\/users\/2$/.test(url)) return new Response(JSON.stringify({ ...ana, followersCount: 0, followingCount: 0, isFollowing: true }));
    if (url.endsWith('/api/users/me/following')) return new Response(JSON.stringify(opts.following ?? [ana]));
    if (url.endsWith('/api/users/discover')) return new Response(JSON.stringify(opts.discover ?? [ana]), { status: opts.discoverStatus ?? 200 });
    if (init?.method === 'POST' && url.endsWith('/api/conversations')) return new Response(JSON.stringify({ id: 7 }), { status: opts.postStatus ?? 201 });
    if (url.endsWith('/follow')) return new Response(JSON.stringify({ userId: 2, following: init?.method === 'POST' }));
    return new Response('[]');
  }) as unknown as jest.Mock;
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  return fetchFn;
}

test('shows people cards from discover', async () => {
  const fetchFn = await openHome();
  expect(await screen.findByText('Hello there')).toBeTruthy();
  expect(fetchFn.mock.calls.map((c) => c[0])).toContain('http://x/api/users/discover');
  expect(screen.getByText('Hello there')).toBeTruthy();
  expect(screen.getAllByText('Home').length).toBeGreaterThan(1);
  expect(screen.getByLabelText('Notifications')).toBeTruthy();
  expect(screen.getByText('Language swap')).toBeTruthy();
  expect(screen.getByText('Interests')).toBeTruthy();
  expect(screen.getByText('Random')).toBeTruthy();
  expect(screen.getAllByText('Ana Lima').length).toBeGreaterThan(0);
  expect(screen.getByTestId('gender-age-badge')).toBeTruthy();
  expect(screen.getByText('29')).toBeTruthy();
  expect(screen.getAllByTestId('story')).toHaveLength(1);
});

test('follow button toggles to Following', async () => {
  const fetchFn = await openHome({ following: [] });
  await fireEvent.press(await screen.findByText('Follow'));
  expect(screen.getByText('Following')).toBeTruthy();
  expect(fetchFn.mock.calls.some((c) => c[0] === 'http://x/api/users/2/follow' && c[1].method === 'POST')).toBe(true);
  expect(screen.getAllByTestId('story')).toHaveLength(1);
});

test('stories row shows only people I follow, and their Follow button starts as Following', async () => {
  const bo = { ...ana, id: 3, displayName: 'Bo Kim', username: 'bo' };
  await openHome({ discover: [ana, bo], following: [ana] });
  expect(await screen.findByText(/Bo Kim/)).toBeTruthy();
  expect(screen.getAllByTestId('story')).toHaveLength(1);
  expect(screen.getByLabelText('Ana Lima story')).toBeTruthy();
  expect(screen.getAllByText('Following')).toHaveLength(1);
  expect(screen.getAllByText('Follow')).toHaveLength(1);
});

test('no stories row when I follow nobody', async () => {
  await openHome({ following: [] });
  expect(await screen.findByText(/Ana Lima/)).toBeTruthy();
  expect(screen.queryByTestId('stories-row')).toBeNull();
});

test('Say Hi creates the chat and opens it', async () => {
  const fetchFn = await openHome();
  await fireEvent.press(await screen.findByText('Say Hi'));
  await waitFor(() => expect(screen.getByTestId('chat-sheet')).toBeTruthy());
  const post = fetchFn.mock.calls.find((c) => c[1]?.method === 'POST' && c[0] === 'http://x/api/conversations');
  expect(JSON.parse(post[1].body)).toEqual({ userId: 2 });
});

test('Say Hi failure shows an error and stays on Home', async () => {
  await openHome({ postStatus: 500 });
  await fireEvent.press(await screen.findByText('Say Hi'));
  expect(await screen.findByText('Could not open the chat. Try again.')).toBeTruthy();
});

test('empty state', async () => {
  await openHome({ discover: [] });
  expect(await screen.findByText(/No people to show yet/)).toBeTruthy();
});

test('error state', async () => {
  await openHome({ discover: { error: 'x' }, discoverStatus: 500 });
  expect(await screen.findByText('Could not load people.')).toBeTruthy();
});

test('tapping a card or a story opens the profile and Back returns Home', async () => {
  await openHome();
  await fireEvent.press(await screen.findByLabelText('Open Ana Lima profile'));
  expect(await screen.findByText(/@ana/)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Back'));
  expect(await screen.findByText('Language swap')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Ana Lima story'));
  expect(await screen.findByText(/@ana/)).toBeTruthy();
});

test('closing the chat sheet returns to Home', async () => {
  await openHome();
  await fireEvent.press(await screen.findByText('Say Hi'));
  await waitFor(() => expect(screen.getByTestId('chat-sheet')).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Back'));
  await waitFor(() => expect(screen.queryByTestId('chat-sheet')).toBeNull());
  expect(screen.getByText('Language swap')).toBeTruthy();
});
