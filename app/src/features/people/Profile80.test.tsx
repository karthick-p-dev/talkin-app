import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';
import { INTEREST_EMOJI, interestEmoji, interestLabel } from '../profile/interestEmoji';

const follow = () => within(screen.getByTestId('follow-button'));
const av = (i: string) => ({ initials: i, color: '#777777' });
const me = { id: 1, username: 'karthick', displayName: 'Karthick', nativeLang: 'ta', learningLangs: ['en'], country: 'India', avatar: av('KA'), interests: ['Travel', 'Skydiving'], followersCount: 1, followingCount: 1 };
const maria = { id: 3, username: 'maria', displayName: 'Maria', avatar: av('MA'), country: 'Spain', nativeLang: 'es', learningLangs: [], interests: ['Coffee'], intro: null, followersCount: 1, followingCount: 1, isFollowing: true, followsMe: true, mutual: true, isBlockedByMe: false, canReview: true, myReview: null, reviewCount: 0, averageStars: null, momentCount: 2 };

const moment = (id: number, text: string, photo: boolean) => ({
  id, author: { id: 3, username: 'maria', displayName: 'Maria' }, text, photos: photo ? [{ id: `p${id}`, url: `/api/media/p${id}`, width: 10, height: 10 }] : [],
  likeCount: 0, likedByMe: false, commentCount: 0, commentsOff: false, mine: false, createdAt: '2026-12-04T10:00:00Z',
});

function server(opts: { moments?: any[]; user?: any; mine?: any[] } = {}) {
  const user = { ...maria, ...(opts.user ?? {}) };
  const moments = opts.moments ?? [moment(11, 'Hello from Maria', false), moment(10, 'photo', true)];
  const calls: string[] = [];
  const fetchFn = jest.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const path = url.replace('http://x', '');
    calls.push(`${method} ${path}`);
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    let m;
    if (path === '/api/users/me') return json(me);
    if (/\/presence$/.test(path)) return json({ online: false, lastSeenAt: null });
    if (path.startsWith('/api/users/search')) return json([{ id: 3, username: 'maria', displayName: 'Maria' }]);
    if (path === '/api/conversations?paged=true') return json([]);
    if (path === '/api/users/1') return json({ ...me, momentCount: (opts.mine ?? []).length, reviewCount: 0 });
    if (path === '/api/users/3') return json(user);
    if ((m = path.match(/^\/api\/users\/(\d+)\/follow$/))) {
      user.isFollowing = method === 'POST';
      user.mutual = user.isFollowing && user.followsMe;
      return json({ userId: 3, following: user.isFollowing });
    }
    if ((m = path.match(/^\/api\/users\/(\d+)\/moments/))) {
      const list = Number(m[1]) === 1 ? opts.mine ?? [] : moments;
      const cursor = new URL(url).searchParams.get('cursor');
      const start = cursor ? Number(cursor) : 0;
      const page = list.slice(start, start + 20);
      return json({ items: page, nextCursor: start + 20 < list.length ? String(start + 20) : null });
    }
    if (/\/api\/moments\/\d+\/comments/.test(path)) return json({ items: [], nextCursor: null });
    if (/\/api\/users\/\d+\/reviews/.test(path)) return json([]);
    return json([]);
  }) as unknown as jest.Mock;
  return { fetchFn, calls, user };
}

async function start(s: ReturnType<typeof server>, tab?: string) {
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const api = new ApiClient(store, 'http://x', s.fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  if (tab) await fireEvent.press(await screen.findByLabelText(tab));
}

async function openMaria() {
  await fireEvent.press(await screen.findByLabelText('Chats'));
  await fireEvent.press(await screen.findByLabelText('New chat'));
  await fireEvent.changeText(await screen.findByLabelText('Username'), 'ma');
  await act(async () => {
    jest.advanceTimersByTime(300);
  });
  await fireEvent.press(await screen.findByLabelText('Chat with Maria'));
  await fireEvent.press(await screen.findByLabelText('Open Maria profile'));
  await screen.findByText('@maria');
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('every known interest has its emoji and any other gets a sparkle', () => {
  expect(Object.keys(INTEREST_EMOJI)).toHaveLength(20);
  expect(interestEmoji('Music')).toBe('🎵');
  expect(interestEmoji('Languages')).toBe('🗣️');
  expect(interestLabel('Skydiving')).toBe('✨ Skydiving');
});

test('a mutual follow shows "Mutual" with the arrow icon, and the interest has its emoji', async () => {
  await start(server());
  await openMaria();
  expect(screen.getByText('Mutual')).toBeTruthy();
  expect(screen.getByTestId('icon-swap-horizontal')).toBeTruthy();
  expect(screen.getByText('☕ Coffee')).toBeTruthy();
});

test('I follow a person who does not follow me: Following; they follow me only: Follow back', async () => {
  await start(server({ user: { mutual: false, followsMe: false } }));
  await openMaria();
  expect(follow().getByText('Following')).toBeTruthy();
  expect(screen.queryByTestId('icon-swap-horizontal')).toBeNull();
});

test('they follow me and I do not follow them shows Follow back', async () => {
  await start(server({ user: { isFollowing: false, mutual: false, followsMe: true } }));
  await openMaria();
  expect(screen.getByText('Follow back')).toBeTruthy();
});

test('tapping Mutual asks "Unfollow?", Cancel keeps it, Unfollow gives Follow back when she still follows me', async () => {
  const s = server();
  await start(s);
  await openMaria();
  await fireEvent.press(screen.getByText('Mutual'));
  expect(await screen.findByText('Unfollow?')).toBeTruthy();
  await fireEvent.press(screen.getByText('Cancel'));
  expect(s.calls.some((c) => c.startsWith('DELETE /api/users/3/follow'))).toBe(false);
  expect(screen.getByText('Mutual')).toBeTruthy();
  await fireEvent.press(screen.getByText('Mutual'));
  await fireEvent.press(await screen.findByText('Unfollow'));
  expect(await screen.findByText('Follow back')).toBeTruthy();
  await fireEvent.press(screen.getByText('Follow back'));
  expect(await screen.findByText('Mutual')).toBeTruthy();
});

test('a person who does not follow me shows Follow, then Following', async () => {
  await start(server({ user: { isFollowing: false, mutual: false, followsMe: false } }));
  await openMaria();
  await fireEvent.press(screen.getByText('Follow'));
  await waitFor(() => expect(follow().getByText('Following')).toBeTruthy());
});

test('profile shows a Moments grid with a photo tile and a text tile, and the stat counts them', async () => {
  await start(server());
  await openMaria();
  expect(await screen.findAllByTestId('moment-tile')).toHaveLength(2);
  expect(screen.getByText('Hello from Maria')).toBeTruthy();
  expect(screen.getByTestId('moments-count').props.children).toBe(2);
});

test('with no moments the section says "No moments yet"', async () => {
  await start(server({ moments: [], user: { momentCount: 0 } }));
  await openMaria();
  expect(await screen.findByText('No moments yet')).toBeTruthy();
});

test('shows 12 tiles at a time and "Show more" adds the next 12', async () => {
  const many = Array.from({ length: 30 }, (_, i) => moment(100 - i, `m${i}`, false));
  await start(server({ moments: many, user: { momentCount: 30 } }));
  await openMaria();
  expect(await screen.findAllByTestId('moment-tile')).toHaveLength(12);
  await fireEvent.press(screen.getByLabelText('Show more moments'));
  expect(await screen.findAllByTestId('moment-tile')).toHaveLength(24);
  await fireEvent.press(screen.getByLabelText('Show more moments'));
  await waitFor(() => expect(screen.getAllByTestId('moment-tile')).toHaveLength(30));
  expect(screen.queryByLabelText('Show more moments')).toBeNull();
});

test('tapping a tile opens the moment with its comments', async () => {
  const s = server();
  await start(s);
  await openMaria();
  await screen.findAllByTestId('moment-tile');
  await fireEvent.press(screen.getAllByLabelText('Comments')[0]);
  expect(await screen.findByTestId('profile-moment-detail')).toBeTruthy();
  await waitFor(() => expect(s.calls).toContain('GET /api/moments/11/comments'));
});

test('tapping the Reviews stat swaps the section to Reviews, and Moments swaps back', async () => {
  await start(server());
  await openMaria();
  expect(screen.getByLabelText('Moments tab').props.accessibilityState.selected).toBe(true);
  await fireEvent.press(screen.getByLabelText('Reviews'));
  expect(screen.getByLabelText('Reviews tab').props.accessibilityState.selected).toBe(true);
  expect(screen.queryByTestId('moment-tile')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Moments tab'));
  expect((await screen.findAllByTestId('moment-tile')).length).toBeGreaterThan(0);
});

test('tapping the Moments stat keeps the Moments section on screen', async () => {
  await start(server());
  await openMaria();
  await fireEvent.press(screen.getByTestId('moments-count'));
  expect(screen.getByTestId('moments-section')).toBeTruthy();
});

test('Me shows my moments, the four stats, and emoji on interests', async () => {
  await start(server({ mine: [{ ...moment(5, 'mine', false), mine: true, author: { id: 1, username: 'karthick' } }] }), 'Me');
  expect(await screen.findByText('✈️ Travel')).toBeTruthy();
  expect(screen.getByText('✨ Skydiving')).toBeTruthy();
  expect(await screen.findAllByTestId('moment-tile')).toHaveLength(1);
  for (const l of ['Followers list', 'Following list', 'Reviews']) expect(screen.getByLabelText(l)).toBeTruthy();
  expect(screen.getByTestId('moments-count').props.children).toBe(1);
  await fireEvent.press(screen.getByLabelText('Reviews'));
  expect(screen.getByLabelText('Reviews tab').props.accessibilityState.selected).toBe(true);
});
