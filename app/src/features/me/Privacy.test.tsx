import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';

const me = { id: 1, username: 'me', displayName: 'Karthick', nativeLang: 'ta', learningLangs: ['en'], country: 'IN', intro: null, interests: [], showReadReceipts: true, lastSeenVisibility: 'everyone' };

async function openPrivacy() {
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const fetchFn = jest.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/api/users/me') && init?.method === 'PUT') return new Response(init.body as string);
    if (url.endsWith('/api/users/me')) return new Response(JSON.stringify(me));
    return new Response('[]');
  }) as unknown as jest.Mock;
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  await fireEvent.press(await screen.findByLabelText('Me'));
  await fireEvent.press(await screen.findByLabelText('Settings'));
  await fireEvent.press(await screen.findByText('Privacy'));
  return fetchFn;
}
const puts = (f: jest.Mock) => f.mock.calls.filter((c) => c[1]?.method === 'PUT').map((c) => JSON.parse(c[1].body));

test('Privacy shows the read receipts switch on and Last seen = Everyone', async () => {
  await openPrivacy();
  const sw = await screen.findByLabelText('Read receipts');
  expect(sw.props.value).toBe(true);
  expect(screen.getByLabelText('Everyone').props.accessibilityState.checked).toBe(true);
  expect(screen.getByLabelText('People I follow')).toBeTruthy();
  expect(screen.getByLabelText('Nobody')).toBeTruthy();
});

test('turning read receipts off saves showReadReceipts=false with the rest of the profile', async () => {
  const f = await openPrivacy();
  await fireEvent(await screen.findByLabelText('Read receipts'), 'valueChange', false);
  await waitFor(() => expect(puts(f)).toHaveLength(1));
  expect(puts(f)[0]).toMatchObject({ showReadReceipts: false, lastSeenVisibility: 'everyone', displayName: 'Karthick', nativeLang: 'ta' });
  expect(screen.getByLabelText('Read receipts').props.value).toBe(false);
});

test('choosing People I follow and then Nobody saves each choice', async () => {
  const f = await openPrivacy();
  await fireEvent.press(await screen.findByLabelText('People I follow'));
  await fireEvent.press(screen.getByLabelText('Nobody'));
  await waitFor(() => expect(puts(f)).toHaveLength(2));
  expect(puts(f).map((p) => p.lastSeenVisibility)).toEqual(['following', 'nobody']);
  expect(screen.getByLabelText('Nobody').props.accessibilityState.checked).toBe(true);
  expect(screen.getByLabelText('Everyone').props.accessibilityState.checked).toBe(false);
});
