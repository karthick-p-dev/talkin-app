import { fireEvent, render, screen } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';

const convs = [
  { id: 7, otherUser: { id: 2, username: 'ana', displayName: 'Ana Lima' }, lastMessage: null, updatedAt: '2020-01-01T10:00:00Z' },
];
const msgs = [
  { id: 1, body: 'vanakkam', senderId: 2, sentAt: '2020-01-01T10:00:00Z' },
  { id: 2, body: 'hello', senderId: 1, sentAt: '2020-01-01T10:01:00Z' },
  { id: 3, body: 'same text', senderId: 2, sentAt: '2020-01-01T10:02:00Z' },
];

async function openChat(sendStatus = 201, list: typeof msgs = msgs) {
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
  const fetchFn = jest.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/api/users/me')) return json({ id: 1, username: 'me', nativeLang: 'en' });
    if (url.endsWith('/api/conversations?paged=true')) return json(convs);
    if (url.endsWith('/messages') && init?.method === 'POST') {
      return json({ id: 99, body: JSON.parse(init.body as string).body, senderId: 1, sentAt: '2020-01-01T11:00:00Z' }, sendStatus);
    }
    if (url.includes('/conversations/7/messages')) return json(list);
    if (url.endsWith('/api/users/2')) return json({ id: 2, username: 'ana', displayName: 'Ana Lima', nativeLang: 'es' });
    if (url.endsWith('/messages/1/translation?lang=en')) return json({ translated: 'hello friend', isTranslated: true });
    if (url.endsWith('/messages/3/translation?lang=en')) return json({ translated: 'same text', isTranslated: false });
    return json({}, 404);
  }) as unknown as jest.Mock;
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  await fireEvent.press(await screen.findByLabelText('Chats'));
  await fireEvent.press(await screen.findByText('Ana Lima'));
  return fetchFn;
}

test('loads messages and shows translation lines for the other person only', async () => {
  const fetchFn = await openChat();
  expect(await screen.findByText('vanakkam')).toBeTruthy();
  expect(await screen.findByText('hello friend')).toBeTruthy();
  const urls = fetchFn.mock.calls.map((c) => c[0]);
  expect(urls).toContain('http://x/api/conversations/7/messages?limit=30');
  expect(urls).toContain('http://x/api/messages/1/translation?lang=en');
  expect(urls).not.toContain('http://x/api/messages/2/translation?lang=en');
  expect(screen.getAllByTestId('bubble-mine')).toHaveLength(1);
});

test('shows the original text when isTranslated is false', async () => {
  await openChat();
  await screen.findByText('hello friend');
  expect(await screen.findAllByText('same text')).toHaveLength(2);
});

test('send posts the message and shows it at once', async () => {
  const fetchFn = await openChat();
  await screen.findByText('vanakkam');
  await fireEvent.changeText(screen.getByLabelText('Message'), 'good morning');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByText('good morning')).toBeTruthy();
  const post = fetchFn.mock.calls.find((c) => c[1]?.method === 'POST' && String(c[0]).endsWith('/messages'));
  expect(post[0]).toBe('http://x/api/conversations/7/messages');
  expect(JSON.parse(post[1].body)).toEqual({ body: 'good morning', clientId: expect.any(String) });
  expect(screen.getByLabelText('Message').props.value).toBe('');
});

test('failed send stays in the chat with a red failed tick', async () => {
  await openChat(500);
  await screen.findByText('vanakkam');
  await fireEvent.changeText(screen.getByLabelText('Message'), 'oops');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByTestId('tick-failed')).toBeTruthy();
  expect(screen.getByText('oops')).toBeTruthy();
});

test('opens full screen: no tab bar, header with name and no language line, back to Chats', async () => {
  await openChat();
  expect(await screen.findByText('Ana Lima')).toBeTruthy();
  expect(screen.queryByText('Spanish ⇄ English')).toBeNull();
  expect(screen.queryByTestId('tab-bar')).toBeNull();
  expect(screen.getByTestId('icon-call-outline')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Back'));
  expect(await screen.findByTestId('chat-row')).toBeTruthy();
  expect(await screen.findByTestId('tab-bar')).toBeTruthy();
});

test('empty chat shows Say hi to the name and send works', async () => {
  await openChat(201, []);
  expect(await screen.findByText('Say hi to Ana Lima')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Message'), 'Hola');
  await fireEvent.press(screen.getByLabelText('Send'));
  expect(await screen.findByText('Hola')).toBeTruthy();
  expect(screen.queryByText(/Say hi to/)).toBeNull();
});
