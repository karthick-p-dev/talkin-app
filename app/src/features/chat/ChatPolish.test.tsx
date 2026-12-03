import { act, fireEvent, render, screen } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';

const convs = [
  { id: 7, otherUser: { id: 2, username: 'ana', displayName: 'Ana Lima' }, lastMessage: null, updatedAt: '2020-01-01T10:00:00Z' },
];
const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString();

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

async function openChat(initial: any[]) {
  const server = { msgs: [...initial] };
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
  const fetchFn = jest.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/api/users/me')) return json({ id: 1, username: 'me', nativeLang: 'en' });
    if (url.endsWith('/api/conversations?paged=true')) return json(convs);
    if (url.includes('/conversations/7/messages')) {
      const after = /after=(\d+)/.exec(url)?.[1];
      return json(after ? server.msgs.filter((m) => m.id > Number(after)) : server.msgs);
    }
    if (url.includes('/reaction')) return new Response(null, { status: 204 });
    if (url.includes('/translation')) return json({ translated: 'x', isTranslated: false });
    if (url.endsWith('/api/users/2')) return json({ id: 2, username: 'ana', displayName: 'Ana Lima', nativeLang: 'es' });
    return json({}, 404);
  }) as unknown as jest.Mock;
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  await fireEvent.press(await screen.findByLabelText('Chats'));
  await fireEvent.press(await screen.findByText('Ana Lima'));
  return { fetchFn, server };
}

test('groups messages under Today, Yesterday and a date line', async () => {
  await openChat([
    { id: 1, body: 'old one', senderId: 2, sentAt: '2020-03-05T10:00:00Z' },
    { id: 2, body: 'yday', senderId: 2, sentAt: daysAgo(1) },
    { id: 3, body: 'now', senderId: 1, sentAt: new Date().toISOString() },
  ]);
  await screen.findByLabelText('Message: old one');
  const labels = screen.getAllByTestId('date-line').map((n) => n.props.children).reverse();
  expect(labels).toEqual(['5 Mar 2020', 'Yesterday', 'Today']);
});

test('polls ?after=<lastId> every 3 s and shows the new message under Today', async () => {
  const { fetchFn, server } = await openChat([{ id: 5, body: 'first', senderId: 2, sentAt: daysAgo(1) }]);
  await screen.findByLabelText('Message: first');
  server.msgs.push({ id: 6, body: 'hola', senderId: 2, sentAt: new Date().toISOString() });
  await act(async () => {
    jest.advanceTimersByTime(3000);
  });
  expect(await screen.findByLabelText('Message: hola')).toBeTruthy();
  expect(fetchFn.mock.calls.map((c) => c[0])).toContain('http://x/api/conversations/7/messages?after=5');
  expect(screen.getAllByTestId('date-line').map((n) => n.props.children).reverse()).toEqual(['Yesterday', 'Today']);
});

test('long-press opens the reaction bar; heart is saved and shown as a pill; tapping it again removes it', async () => {
  const { fetchFn } = await openChat([{ id: 1, body: 'hola', senderId: 2, sentAt: new Date().toISOString() }]);
  await fireEvent(await screen.findByLabelText('Message: hola'), 'longPress');
  expect(screen.getByTestId('reaction-bar')).toBeTruthy();
  ['Heart', 'Laugh', 'Wow', 'Sad', 'Thumbs up'].forEach((l) => expect(screen.getByLabelText(l)).toBeTruthy());
  await fireEvent.press(screen.getByLabelText('Heart'));
  expect(await screen.findByTestId('reaction-pills')).toBeTruthy();
  expect(screen.getByText('❤️')).toBeTruthy();
  expect(screen.queryByTestId('reaction-bar')).toBeNull();
  const put = fetchFn.mock.calls.find((c) => c[1]?.method === 'PUT');
  expect(put[0]).toBe('http://x/api/messages/1/reaction');
  expect(JSON.parse(put[1].body)).toEqual({ kind: 'heart' });

  await fireEvent(screen.getByLabelText('Message: hola'), 'longPress');
  await fireEvent.press(screen.getByLabelText('Heart'));
  expect(screen.queryByTestId('reaction-pills')).toBeNull();
  expect(fetchFn.mock.calls.some((c) => c[1]?.method === 'DELETE' && c[0] === 'http://x/api/messages/1/reaction')).toBe(true);
});

test('a reaction from the other person shows up on my message after the next sync', async () => {
  const { server } = await openChat([{ id: 1, body: 'hola', senderId: 1, sentAt: new Date().toISOString(), reactions: [] }]);
  await screen.findByText('hola');
  expect(screen.queryByTestId('reaction-pills')).toBeNull();
  server.msgs[0] = { ...server.msgs[0], reactions: [{ userId: 2, kind: 'heart' }] };
  await act(async () => {
    jest.advanceTimersByTime(6000);
  });
  expect(await screen.findByText('❤️')).toBeTruthy();
});
