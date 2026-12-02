import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';

function setup(me: unknown, putStatus = 200) {
  const fetchFn = jest.fn(async (url: string, init: RequestInit) => {
    if (init.method === 'PUT') return new Response(JSON.stringify(me), { status: putStatus });
    return new Response(JSON.stringify(me), { status: 200 });
  }) as unknown as jest.Mock;
  const store = new MemoryTokenStore();
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  return { fetchFn, store, api };
}

async function signedIn(store: MemoryTokenStore) {
  await store.set({ accessToken: 'a', refreshToken: 'r' });
}

test('shows setup when the profile has no native language', async () => {
  const { store, api } = setup({ nativeLang: null });
  await signedIn(store);
  await render(<App store={store} api={api} />);
  expect(await screen.findByText('About you')).toBeTruthy();
});

test('skips setup when the profile has a native language', async () => {
  const { store, api } = setup({ nativeLang: 'ta' });
  await signedIn(store);
  await render(<App store={store} api={api} />);
  expect((await screen.findAllByText('Talkin')).length).toBeGreaterThan(0);
  expect(screen.queryByText('About you')).toBeNull();
});

test('two steps, then Finish calls PUT /api/users/me', async () => {
  const { fetchFn, store, api } = setup({ nativeLang: null });
  await signedIn(store);
  await render(<App store={store} api={api} />);
  await fireEvent.changeText(await screen.findByLabelText('Display name'), 'Asha');
  await fireEvent.changeText(screen.getByLabelText('Country'), 'IN');
  await fireEvent.press(screen.getByText('Next'));
  expect(await screen.findByText('Languages and interests')).toBeTruthy();
  expect(screen.getByText('Finish').parent).toBeTruthy();
  await fireEvent.press(screen.getAllByLabelText('Tamil')[0]);
  await fireEvent.press(screen.getAllByLabelText('English')[1]);
  await fireEvent.press(screen.getByLabelText('Music'));
  await fireEvent.changeText(screen.getByLabelText('Intro'), 'Hello');
  await fireEvent.press(screen.getByText('Finish'));
  await waitFor(() => expect(screen.queryByText('Languages and interests')).toBeNull());
  const put = fetchFn.mock.calls.find((c) => c[1].method === 'PUT');
  expect(put[0]).toBe('http://x/api/users/me');
  expect(JSON.parse(put[1].body)).toEqual({
    displayName: 'Asha',
    country: 'IN',
    nativeLang: 'ta',
    learningLangs: ['en'],
    interests: ['Music'],
    intro: 'Hello',
  });
});

test('shows an error and stays when saving fails', async () => {
  const { store, api } = setup({ nativeLang: null }, 500);
  await signedIn(store);
  await render(<App store={store} api={api} />);
  await fireEvent.changeText(await screen.findByLabelText('Display name'), 'Asha');
  await fireEvent.press(screen.getByText('Next'));
  await fireEvent.press(screen.getAllByLabelText('Tamil')[0]);
  await fireEvent.press(screen.getByText('Finish'));
  expect(await screen.findByText(/Could not save/)).toBeTruthy();
});
