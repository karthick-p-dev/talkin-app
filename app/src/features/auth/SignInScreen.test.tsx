import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';
import { AuthProvider, EmailAuthProvider, ProviderName } from '../../auth/AuthProvider';

function fakeProvider(name: ProviderName, credential: string): AuthProvider {
  return { name, getCredential: async () => ({ credential }) };
}

const providers = {
  google: fakeProvider('google', 'g-token'),
  meta: fakeProvider('meta', 'm-token'),
  email: new EmailAuthProvider(),
};

function setup(status: number, body: unknown) {
  const fetchFn = jest.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
  const store = new MemoryTokenStore();
  const api = new ApiClient(store, 'http://x', fetchFn);
  return { fetchFn: fetchFn as unknown as jest.Mock, store, api };
}

const ok = { token: 'access-1', refreshToken: 'refresh-1' };

test.each([
  ['Continue with Google', 'google', 'g-token'],
  ['Continue with Meta', 'meta', 'm-token'],
])('%s logs in, stores tokens and opens the app', async (label, provider, credential) => {
  const { fetchFn, store, api } = setup(200, ok);
  await render(<App store={store} api={api} providers={providers} />);
  await fireEvent.press(await screen.findByText(label));
  await waitFor(async () => expect(await store.get()).toEqual({ accessToken: 'access-1', refreshToken: 'refresh-1' }));
  const [url, init] = fetchFn.mock.calls[0];
  expect(url).toBe('http://x/api/auth/login');
  expect(JSON.parse(init.body)).toEqual({ provider, identifier: '', credential });
  expect(screen.queryByText(label)).toBeNull();
});

test('email sign-in sends email and password', async () => {
  const { fetchFn, store, api } = setup(200, ok);
  await render(<App store={store} api={api} providers={providers} />);
  await fireEvent.press(await screen.findByText('Continue with email'));
  await fireEvent.changeText(screen.getByLabelText('Email'), 'a@b.com');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'secret12');
  await fireEvent.press(screen.getByText('Sign in'));
  await waitFor(async () => expect(await store.get()).not.toBeNull());
  expect(JSON.parse(fetchFn.mock.calls[0][1].body)).toEqual({
    provider: 'email',
    identifier: 'a@b.com',
    credential: 'secret12',
  });
});

test('a 401 shows an error and stores nothing', async () => {
  const { store, api } = setup(401, { code: 'UNAUTHORIZED' });
  await render(<App store={store} api={api} providers={providers} />);
  await fireEvent.press(await screen.findByText('Continue with Google'));
  expect(await screen.findByText(/Sign-in failed/)).toBeTruthy();
  expect(await store.get()).toBeNull();
  expect(screen.getByText('Continue with Google')).toBeTruthy();
});

test('a provider failure shows its message', async () => {
  const { store, api } = setup(200, ok);
  const bad = { ...providers, meta: { name: 'meta' as const, getCredential: async () => { throw new Error('Cancelled'); } } };
  await render(<App store={store} api={api} providers={bad} />);
  await fireEvent.press(await screen.findByText('Continue with Meta'));
  expect(await screen.findByText('Cancelled')).toBeTruthy();
});
