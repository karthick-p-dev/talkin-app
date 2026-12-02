import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';

const me = {
  id: 1, username: 'me', displayName: 'Karthick', nativeLang: 'ta', learningLangs: ['en', 'es'],
  country: 'IN', intro: null, avatar: { initials: 'KA', color: '#123456' }, followersCount: 4, followingCount: 9,
};

async function openMe(opts: { blocked?: unknown; blockedStatus?: number; logoutStatus?: number } = {}) {
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r1' });
  const fetchFn = jest.fn(async (url: string) => {
    if (url.endsWith('/api/users/me')) return new Response(JSON.stringify(me));
    if (url.endsWith('/api/users/blocked')) return new Response(JSON.stringify(opts.blocked ?? []), { status: opts.blockedStatus ?? 200 });
    if (url.endsWith('/api/auth/logout')) return new Response(null, { status: opts.logoutStatus ?? 204 });
    return new Response('[]');
  }) as unknown as jest.Mock;
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  await fireEvent.press(await screen.findByLabelText('Me'));
  return { fetchFn, store };
}

test('Me shows profile, counts, chips and progress', async () => {
  await openMe();
  expect(await screen.findByText('Karthick')).toBeTruthy();
  expect(screen.getByText('4')).toBeTruthy();
  expect(screen.getByText('9')).toBeTruthy();
  expect(screen.getByTestId('chip-speak')).toBeTruthy();
  expect(screen.getAllByTestId('chip-learning')).toHaveLength(2);
  expect(screen.getByText('Profile 80% complete')).toBeTruthy();
});

test('Settings lists rows and the block list', async () => {
  await openMe({ blocked: [{ id: 5, username: 'spam', displayName: null }] });
  await fireEvent.press(await screen.findByLabelText('Settings'));
  for (const t of ['Edit profile', 'Notifications', 'Appearance', 'Privacy', 'Block list', 'Log out']) expect(await screen.findByText(t)).toBeTruthy();
  expect(await screen.findByText('spam')).toBeTruthy();
});

test('Settings shows empty block list', async () => {
  await openMe();
  await fireEvent.press(await screen.findByLabelText('Settings'));
  expect(await screen.findByText('No blocked people.')).toBeTruthy();
});

test('Log out calls the API, clears tokens and returns to sign in', async () => {
  const { fetchFn, store } = await openMe();
  await fireEvent.press(await screen.findByLabelText('Settings'));
  await fireEvent.press(await screen.findByText('Log out'));
  await waitFor(async () => expect(await store.get()).toBeNull());
  const call = fetchFn.mock.calls.find((c) => c[0] === 'http://x/api/auth/logout');
  expect(call[1].method).toBe('POST');
  expect(JSON.parse(call[1].body)).toEqual({ refreshToken: 'r1' });
  expect(await screen.findByText(/Google/i)).toBeTruthy();
});

test('Log out still clears tokens when the server fails', async () => {
  const { store } = await openMe({ logoutStatus: 500 });
  await fireEvent.press(await screen.findByLabelText('Settings'));
  await fireEvent.press(await screen.findByText('Log out'));
  await waitFor(async () => expect(await store.get()).toBeNull());
});
