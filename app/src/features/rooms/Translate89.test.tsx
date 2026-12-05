import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';
import { MemoryPrefsStore } from '../../prefs';

const face = (id: number, name: string) => ({
  userId: id, displayName: name, username: name.toLowerCase(), avatar: { initials: name.slice(0, 2).toUpperCase(), color: '#7986cb' }, country: 'ES', gender: null, age: null,
});
const ME = face(1, 'Karthick');
const MARIA = face(2, 'Maria');
const member = (f: ReturnType<typeof face>, role: string) => ({ user: f, role, handRaised: false, joinedAt: '2026-12-04T10:00:00Z' });
const room = {
  id: 7, topic: 'Café y charla', language: 'es', joinPolicy: 'EVERYONE', state: 'LIVE', autoAccept: false, host: MARIA, myRole: 'MEMBER', seatCount: 2, watcherCount: 0,
  createdAt: new Date().toISOString(), endsAt: new Date(Date.now() + 45 * 60000 + 20000).toISOString(), members: [member(MARIA, 'HOST'), member(ME, 'MEMBER')],
};
const msg = (id: number, sender: ReturnType<typeof face>, body: string) => ({ id, roomId: 7, senderId: sender.userId, sender, body, clientId: null, createdAt: '2026-12-04T10:00:00Z' });

interface Opts {
  autoTranslate?: boolean;
  translate?: (b: { text: string; lang: string }) => Response;
  messages?: ReturnType<typeof msg>[];
}
const seen: { method: string; path: string; body?: any }[] = [];
const translations = () => seen.filter((c) => c.path === '/api/translate').map((c) => c.body as { text: string; lang: string });

async function open(o: Opts = {}) {
  seen.length = 0;
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const messages = o.messages ?? [msg(1, MARIA, 'Hola a todos'), msg(2, ME, 'Hello')];
  const ok = (body: unknown, status = 200) => new Response(body === undefined ? '' : JSON.stringify(body), { status });
  const fetchFn = jest.fn(async (url: string, init?: { method?: string; body?: string }) => {
    const method = init?.method ?? 'GET';
    const path = url.replace('http://x', '');
    const body = init?.body ? JSON.parse(init.body) : undefined;
    seen.push({ method, path, body });
    if (path === '/api/users/me' && method === 'GET') return ok({ id: 1, username: 'karthick', nativeLang: 'en', learningLangs: ['es'], autoTranslate: o.autoTranslate ?? false });
    if (path === '/api/users/me' && method === 'PUT') return ok({ id: 1, username: 'karthick', nativeLang: 'en', ...body });
    if (path === '/api/translate') return o.translate ? o.translate(body) : ok({ translated: `[${body.lang}] ${body.text}`, isTranslated: true });
    if (path.startsWith('/api/rooms?paged=true')) return ok({ items: [{ id: 7, topic: room.topic, language: 'es', host: MARIA, seatCount: 2, watcherCount: 0, joinPolicy: 'EVERYONE', firstFaces: [MARIA] }], page: 0, hasMore: false });
    if (path.endsWith('/join')) return ok(room);
    if (path === '/api/rooms/7/messages' && method === 'POST') return ok({ ...msg(50, ME, body.body), clientId: body.clientId }, 201);
    if (path.startsWith('/api/rooms/7/messages')) return ok({ items: messages, nextBefore: null });
    if (path === '/api/rooms/7') return ok(room);
    if (path.startsWith('/api/users/presence')) return ok({});
    return ok([]);
  });
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} prefsStore={new MemoryPrefsStore({ notifyMessages: true, notifyFollowers: true, writeTo: 'their', showYouWrote: true, partyRulesSeen: true })} />);
  await fireEvent.press(await screen.findByLabelText('Party'));
}
const enter = async () => {
  await fireEvent.press(await screen.findByLabelText('Join Café y charla'));
  await screen.findByTestId('room-screen');
};

test('party chat: an icon sits next to other people\'s messages and not next to mine', async () => {
  await open();
  await enter();
  await screen.findByText(/Hola a todos/);
  expect(screen.getAllByLabelText('Translate message')).toHaveLength(1);
});

test('party chat: tap shows the translation with "Translated by AI"; no request before the tap', async () => {
  await open();
  await enter();
  await screen.findByText(/Hola a todos/);
  expect(translations()).toHaveLength(0);
  await fireEvent.press(screen.getByLabelText('Translate message'));
  expect(await screen.findByText('[en] Hola a todos')).toBeTruthy();
  expect(screen.getByText('Translated by AI')).toBeTruthy();
  expect(translations()).toEqual([{ text: 'Hola a todos', lang: 'en' }]);
  expect(seen.some((c) => c.path.includes('/translation'))).toBe(false);
  await fireEvent.press(screen.getByLabelText('Hide translation'));
  expect(screen.queryByText('[en] Hola a todos')).toBeNull();
});

test('party chat: the chip opens the language page and a pick changes the translation', async () => {
  await open();
  await enter();
  await fireEvent.press(await screen.findByLabelText('Translate message'));
  await screen.findByText('[en] Hola a todos');
  await fireEvent.press(screen.getByLabelText('Change language'));
  expect(await screen.findByText('Translate to')).toBeTruthy();
  expect(screen.getByText('Use for everything')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('French'));
  expect(await screen.findByText('[fr] Hola a todos')).toBeTruthy();
  expect(screen.queryByTestId('translate-language-page')).toBeNull();
});

test('"Use for everything" saves the language as my default', async () => {
  await open();
  await enter();
  await fireEvent.press(await screen.findByLabelText('Translate message'));
  await screen.findByText('[en] Hola a todos');
  await fireEvent.press(screen.getByLabelText('Change language'));
  await fireEvent(await screen.findByLabelText('Use for everything'), 'valueChange', true);
  await fireEvent.press(screen.getByLabelText('French'));
  await waitFor(() => expect(seen.some((c) => c.method === 'PUT' && c.body?.translateTo === 'fr')).toBe(true));
});

test('party chat: the daily limit and a server error show their cards', async () => {
  await open({ translate: () => new Response(JSON.stringify({ code: 'DAILY_LIMIT', limit: 10000 }), { status: 429 }) });
  await enter();
  await fireEvent.press(await screen.findByLabelText('Translate message'));
  expect(await screen.findByTestId('limit-card')).toBeTruthy();
});

test('party chat: a 503 shows "Couldn\'t translate"', async () => {
  await open({ translate: () => new Response('{}', { status: 503 }) });
  await enter();
  await fireEvent.press(await screen.findByLabelText('Translate message'));
  expect(await screen.findByTestId('error-card')).toBeTruthy();
});

test('auto mode: other people\'s party messages show the translated line at once, the topic does not', async () => {
  await open({ autoTranslate: true });
  await enter();
  expect(await screen.findByText('[en] Hola a todos')).toBeTruthy();
  expect(translations().map((t) => t.text)).toEqual(['Hola a todos']);
  expect(screen.getByLabelText('Translate topic')).toBeTruthy();
});

test('auto mode shows nothing when the message is already in my language', async () => {
  await open({ autoTranslate: true, translate: (b) => new Response(JSON.stringify({ translated: b.text, isTranslated: false }), { status: 200 }) });
  await enter();
  await screen.findByText(/Hola a todos/);
  await waitFor(() => expect(translations()).toHaveLength(1));
  expect(screen.queryByTestId('translation-block')).toBeNull();
});

test('tap mode: no request until I tap', async () => {
  await open({ autoTranslate: false });
  await enter();
  await screen.findByText(/Hola a todos/);
  expect(translations()).toHaveLength(0);
});

test('the party topic in the header has an icon that translates it', async () => {
  await open();
  await enter();
  await fireEvent.press(await screen.findByLabelText('Translate topic'));
  expect(await screen.findByText('[en] Café y charla')).toBeTruthy();
});

test('the party topic in the list has an icon that translates it', async () => {
  await open();
  await fireEvent.press(await screen.findByLabelText('Translate topic'));
  expect(await screen.findByText('[en] Café y charla')).toBeTruthy();
});

test('writing: the translate icon turns write mode on; the purple send sends the translation and "You wrote" shows my words', async () => {
  await open();
  await enter();
  await fireEvent.press(await screen.findByLabelText('Translate what I write'));
  expect(screen.getByTestId('write-line')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Party message'), 'good morning');
  const send = await screen.findByLabelText('Send translation', undefined, { timeout: 3000 });
  expect(await screen.findByTestId('write-preview')).toHaveTextContent('[es] good morning');
  await fireEvent.press(send);
  await waitFor(() => expect(seen.find((c) => c.method === 'POST' && c.path === '/api/rooms/7/messages')?.body.body).toBe('[es] good morning'));
  expect(await screen.findByText('You wrote: good morning')).toBeTruthy();
});

test('writing: the normal send button sends my own words even while write mode is on', async () => {
  await open();
  await enter();
  await fireEvent.press(await screen.findByLabelText('Translate what I write'));
  await fireEvent.changeText(screen.getByLabelText('Party message'), 'good morning');
  await fireEvent.press(screen.getByLabelText('Send'));
  await waitFor(() => expect(seen.find((c) => c.method === 'POST' && c.path === '/api/rooms/7/messages')?.body.body).toBe('good morning'));
});
