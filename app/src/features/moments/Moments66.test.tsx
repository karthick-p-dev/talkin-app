import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';
import { TABS } from '../../navigation/MainTabs';
import { timeAgo } from './timeAgo';

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchImageLibraryAsync: jest.fn(async () => ({
    canceled: false,
    assets: [
      { uri: 'file:///a.heic', width: 4000, height: 3000 },
      { uri: 'file:///b.webp', width: 800, height: 600 },
    ],
  })),
}));
jest.mock('./photos', () => ({
  toJpeg: jest.fn(async (uri: string) => ({ uri: uri.replace(/\.\w+$/, '.jpg') })),
  uploadPhoto: jest.fn(async (_api: unknown, uri: string) => ({ id: `m-${uri}`, url: '/api/media/x', width: 10, height: 10 })),
}));

const author = { id: 2, displayName: 'Maria Garcia', username: 'maria', avatar: { initials: 'MG', color: '#123456' }, country: 'ES', gender: 'female', age: 28 };
const mk = (id: number, extra: object = {}) => ({
  id, author, text: `Hola ${id}`, photos: [], lang: 'es', likeCount: 0, likedByMe: false, commentCount: 3, commentsOff: false, mine: false, createdAt: new Date().toISOString(), ...extra,
});

async function openMoments(feed: object[] = [mk(10)]) {
  let list = [...feed];
  const calls: string[] = [];
  const bodies: Record<string, unknown> = {};
  const fetchFn = jest.fn(async (url: string, init?: { method?: string; body?: string }) => {
    const path = url.replace('http://x', '');
    const m = init?.method ?? 'GET';
    calls.push(`${m} ${path}`);
    const ok = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    if (path === '/api/users/me') return ok({ id: 1, username: 'me', nativeLang: 'en' });
    if (path.startsWith('/api/moments?')) return ok({ items: list, nextCursor: null });
    if (path === '/api/moments' && m === 'POST') {
      bodies.create = JSON.parse(init!.body!);
      const made = mk(99, { text: (bodies.create as { text: string }).text, mine: true, author: { ...author, id: 1, displayName: 'Me' } });
      list = [made, ...list];
      return ok(made, 201);
    }
    if (/\/api\/moments\/\d+\/like$/.test(path)) return ok({ likeCount: m === 'POST' ? 1 : 0, likedByMe: m === 'POST' });
    if (/\/api\/moments\/\d+$/.test(path) && m === 'DELETE') {
      const id = Number(path.split('/').pop());
      list = list.filter((x) => (x as { id: number }).id !== id);
      return new Response(null, { status: 204 });
    }
    if (path === '/api/translate') return ok({ translated: 'Hello', isTranslated: true });
    return ok([]);
  });
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  await fireEvent.press(await screen.findByLabelText('Moments'));
  return { calls, bodies };
}

test('Moments is the second tab, between Home and Rooms, with images icons', () => {
  expect(TABS.map((t) => t.key).slice(0, 3)).toEqual(['home', 'moments', 'rooms']);
  expect(TABS[1]).toMatchObject({ icon: 'images-outline', activeIcon: 'images' });
});

test('time ago is short', () => {
  const now = Date.parse('2026-01-01T12:00:00Z');
  expect(timeAgo('2026-01-01T11:48:00Z', now)).toBe('12 min');
  expect(timeAgo('2026-01-01T10:00:00Z', now)).toBe('2 h');
});

test('my own moment has no translate icon, and the chip opens the language page', async () => {
  await openMoments([mk(10), mk(11, { mine: true, text: 'My words' })]);
  await screen.findByText('My words');
  expect(screen.getAllByLabelText('Translate moment')).toHaveLength(1);
  await fireEvent.press(screen.getByLabelText('Translate moment'));
  await screen.findByText('Hello');
  await fireEvent.press(screen.getByLabelText('Change language'));
  expect(await screen.findByTestId('translate-language-page')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Back'));
  expect(screen.queryByTestId('translate-language-page')).toBeNull();
});

test('feed shows the card, three segments, translate and optimistic like', async () => {
  const { calls } = await openMoments();
  expect(await screen.findByText('Hola 10')).toBeTruthy();
  expect(screen.getByText('For you')).toBeTruthy();
  expect(screen.getByText('Following')).toBeTruthy();
  expect(screen.getByText('My languages')).toBeTruthy();
  expect(screen.getByText('Spain · now')).toBeTruthy();
  expect(screen.getByTestId('gender-age-badge')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Translate moment'));
  expect(await screen.findByText('Hello')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Like'));
  expect(screen.getByTestId('like-count')).toHaveTextContent('1');
  expect(screen.getByTestId('icon-heart')).toBeTruthy();
  await waitFor(() => expect(calls).toContain('POST /api/moments/10/like'));
  await fireEvent.press(screen.getByLabelText('My languages'));
  await waitFor(() => expect(calls.some((c) => c.includes('tab=lang'))).toBe(true));
});

test('empty feed says so', async () => {
  await openMoments([]);
  expect(await screen.findByText('No moments yet. Share the first one.')).toBeTruthy();
});

test('menu: others get Report, mine get Delete and Turn off comments; delete removes it', async () => {
  const { calls } = await openMoments([mk(10), mk(11, { mine: true, text: 'Mine' })]);
  await screen.findByText('Mine');
  await fireEvent.press(screen.getAllByLabelText('More options')[0]);
  expect(screen.getByLabelText('Report')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('moment-menu-dim'));
  await fireEvent.press(screen.getAllByLabelText('More options')[1]);
  expect(screen.getByLabelText('Turn off comments')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Delete'));
  expect(screen.getByText('Delete this moment?')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Delete'));
  await waitFor(() => expect(calls).toContain('DELETE /api/moments/11'));
  await waitFor(() => expect(screen.queryByText('Mine')).toBeNull());
  expect(calls).toContain('DELETE /api/moments/11');
});

test('new moment: Post stays off until text or photo, photos upload, then posts at the top', async () => {
  const { bodies } = await openMoments([]);
  await fireEvent.press(await screen.findByLabelText('New moment'));
  expect(screen.getByTestId('char-count')).toHaveTextContent('0/500');
  expect(screen.getByLabelText('Post')).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('Moment text'), 'Hello world');
  expect(screen.getByTestId('char-count')).toHaveTextContent('11/500');
  await fireEvent.press(screen.getByLabelText('Add photos'));
  await waitFor(() => expect(screen.getAllByTestId('pick')).toHaveLength(2));
  await waitFor(() => expect(screen.getByLabelText('Post')).toBeEnabled());
  await fireEvent.press(screen.getAllByLabelText('Remove photo')[1]);
  expect(screen.getAllByTestId('pick')).toHaveLength(1);
  await fireEvent.press(screen.getByLabelText('Post'));
  expect(await screen.findByText('Hello world')).toBeTruthy();
  expect(bodies.create).toEqual({ text: 'Hello world', mediaIds: ['m-file:///a.jpg'] });
});
