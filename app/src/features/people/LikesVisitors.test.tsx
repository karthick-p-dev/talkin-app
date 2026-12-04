import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';
import { timeAgo } from './ActivitySheet';

const av = (i: string) => ({ initials: i, color: '#777777' });
const kenjiReview = { id: 20, reviewerId: 4, reviewerName: 'Kenji', reviewerAvatar: av('KE'), text: 'Kind', createdAt: '2026-11-10T10:00:00Z', hidden: false };

function server() {
  const st = {
    liked: false,
    kenjiHidden: false,
    myReview: null as any,
    mariaReview: { id: 30, reviewerId: 1, reviewerName: 'Karthick', reviewerAvatar: av('KA'), text: 'Great', createdAt: '2026-11-11T10:00:00Z' } as any,
  };
  st.myReview = st.mariaReview;
  const calls: { url: string; method: string }[] = [];
  const fetchFn = jest.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const path = url.replace('http://x', '');
    calls.push({ url: path, method });
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    let m;
    if (path === '/api/users/me') return json({ id: 1, username: 'karthick', displayName: 'Karthick', nativeLang: 'ta', learningLangs: ['en'], country: 'India', avatar: av('KA'), interests: ['x'], intro: 'hi', followersCount: 0, followingCount: 0, likesCount: 4, visitorsCount: 7 });
    if (path === '/api/users/me/following') return json([]);
    if (path === '/api/users/discover') return json([]);
    if (path.startsWith('/api/users/search')) return json([{ id: 2, username: 'luna', displayName: 'Luna' }, { id: 3, username: 'maria', displayName: 'Maria' }]);
    if (path.startsWith('/api/users/me/likes')) return json([{ id: 2, username: 'luna', displayName: 'Luna', avatar: av('LU'), country: 'Spain', at: new Date().toISOString() }]);
    if (path.startsWith('/api/users/me/visitors')) return json([{ id: 3, username: 'maria', displayName: 'Maria', avatar: av('MA'), at: new Date().toISOString() }]);
    if (path.startsWith('/api/users/me/visited')) return json([{ id: 4, username: 'kenji', displayName: 'Kenji', avatar: av('KE'), at: new Date(Date.now() - 2 * 3600_000).toISOString() }]);
    if ((m = path.match(/^\/api\/users\/me\/reviews\/(\d+)\/hidden$/))) {
      st.kenjiHidden = method === 'PUT';
      return json({});
    }
    if ((m = path.match(/^\/api\/users\/(\d+)\/like$/))) {
      st.liked = method === 'PUT';
      return json({ userId: 2, isLikedByMe: st.liked, likesCount: st.liked ? 1 : 0 });
    }
    if (path === '/api/users/3/review' && method === 'DELETE') {
      st.mariaReview = null;
      st.myReview = null;
      return json({});
    }
    if ((m = path.match(/^\/api\/users\/(\d+)$/))) {
      const id = Number(m[1]);
      if (id === 1) return json({ id: 1, username: 'karthick', displayName: 'Karthick', avatar: av('KA'), followersCount: 0, followingCount: 0, likesCount: 4, reviewCount: 1, canReview: false, myReview: null });
      if (id === 2) return json({ id: 2, username: 'luna', displayName: 'Luna', avatar: av('LU'), nativeLang: 'es', followersCount: 3, followingCount: 2, likesCount: st.liked ? 1 : 0, isLikedByMe: st.liked, canReview: false, reviewCount: 0 });
      if (id === 4) return json({ id: 4, username: 'kenji', displayName: 'Kenji', avatar: av('KE'), nativeLang: 'ja', followersCount: 0, followingCount: 0, likesCount: 0, canReview: false, reviewCount: 0 });
      return json({ id: 3, username: 'maria', displayName: 'Maria', avatar: av('MA'), nativeLang: 'es', followersCount: 1, followingCount: 1, likesCount: 9, isLikedByMe: false, canReview: true, myReview: st.myReview, reviewCount: st.mariaReview ? 1 : 0 });
    }
    if (path.startsWith('/api/users/1/reviews')) return json([{ ...kenjiReview, hidden: st.kenjiHidden }]);
    if (path.startsWith('/api/users/3/reviews')) return json(st.mariaReview ? [st.mariaReview] : []);
    return json([]);
  }) as unknown as jest.Mock;
  return { fetchFn, calls };
}

async function start(tab: string) {
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const s = server();
  const api = new ApiClient(store, 'http://x', s.fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  await fireEvent.press(await screen.findByLabelText(tab));
  return s;
}

async function open(term: string, username: string) {
  await fireEvent.press(await screen.findByLabelText('New chat'));
  await fireEvent.changeText(await screen.findByLabelText('Username'), term);
  await act(async () => {
    jest.advanceTimersByTime(300);
  });
  const name = username[0].toUpperCase() + username.slice(1);
  await fireEvent.press(await screen.findByLabelText(`Chat with ${name}`));
  await fireEvent.press(await screen.findByLabelText(`Open ${name} profile`));
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('timeAgo words', () => {
  const now = Date.parse('2026-12-03T12:00:00Z');
  expect(timeAgo('2026-12-03T11:59:50Z', now)).toBe('just now');
  expect(timeAgo('2026-12-03T10:00:00Z', now)).toBe('2h ago');
  expect(timeAgo('2026-12-01T12:00:00Z', now)).toBe('2d ago');
});

test('heart fills, Likes goes 0 to 1, and back on unlike', async () => {
  const s = await start('Chats');
  await open('lu', 'luna');
  expect((await screen.findByTestId('likes-count')).props.children).toBe(0);
  await fireEvent.press(screen.getByLabelText('Like'));
  await waitFor(() => expect(screen.getByTestId('likes-count').props.children).toBe(1));
  expect(screen.getByTestId('icon-heart')).toBeTruthy();
  expect(s.calls.some((c) => c.url === '/api/users/2/like' && c.method === 'PUT')).toBe(true);
  await fireEvent.press(screen.getByLabelText('Unlike'));
  await waitFor(() => expect(screen.getByTestId('likes-count').props.children).toBe(0));
  expect(screen.getByTestId('icon-heart-outline')).toBeTruthy();
});

test('Likes on someone else is a count only, and Visitors is not shown', async () => {
  await start('Chats');
  await open('lu', 'luna');
  await screen.findByTestId('likes-count');
  expect(screen.getByLabelText('Likes').props.accessibilityRole).not.toBe('button');
  expect(screen.queryByLabelText('Visitors')).toBeNull();
});

test('Me shows Likes and Visitors; Likes opens the list and a row opens the profile', async () => {
  await start('Me');
  expect((await screen.findByTestId('visitors-count')).props.children).toBe(7);
  await waitFor(() => expect(screen.getByTestId('likes-count').props.children).toBe(4));
  await fireEvent.press(screen.getByLabelText('Likes'));
  expect(await screen.findByText('People who liked you')).toBeTruthy();
  await fireEvent.press(await screen.findByLabelText('Open Luna profile'));
  expect(await screen.findByText(/@luna/)).toBeTruthy();
});

test('Visitors sheet has Visitors and Visited tabs with times', async () => {
  await start('Me');
  await fireEvent.press(await screen.findByLabelText('Visitors'));
  expect(await screen.findByText('just now')).toBeTruthy();
  expect(screen.getByText(/Maria/)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Visited tab'));
  expect(await screen.findByText('2h ago')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Open Kenji profile'));
  expect(await screen.findByText(/@kenji/)).toBeTruthy();
});

test('Me review menu: Hide shows Hidden tag, Unhide clears it', async () => {
  const s = await start('Me');
  await fireEvent.press(await screen.findByLabelText('Reviews tab'));
  await fireEvent.press(await screen.findByLabelText('Review menu'));
  await fireEvent.press(screen.getByLabelText('Hide'));
  expect(await screen.findByText('Hidden')).toBeTruthy();
  expect(s.calls.some((c) => c.url === '/api/users/me/reviews/20/hidden' && c.method === 'PUT')).toBe(true);
  await fireEvent.press(screen.getByLabelText('Review menu'));
  await fireEvent.press(screen.getByLabelText('Unhide'));
  await waitFor(() => expect(screen.queryByText('Hidden')).toBeNull());
  expect(s.calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/hidden'))).toBe(true);
});

test('my review on Maria: menu Delete asks first, then removes it and Write a review returns', async () => {
  const s = await start('Chats');
  await open('ma', 'maria');
  await fireEvent.press(await screen.findByLabelText('Reviews tab'));
  expect(await screen.findByText('Edit your review')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Review menu'));
  await fireEvent.press(screen.getByLabelText('Delete'));
  expect(screen.getByText('Delete your review?')).toBeTruthy();
  expect(s.calls.some((c) => c.method === 'DELETE')).toBe(false);
  await fireEvent.press(screen.getByText('Confirm delete'));
  expect(await screen.findByText('Write a review')).toBeTruthy();
  expect(screen.queryByTestId('review-row')).toBeNull();
  expect(s.calls.some((c) => c.url === '/api/users/3/review' && c.method === 'DELETE')).toBe(true);
});

test('my review menu Edit opens the edit sheet', async () => {
  await start('Chats');
  await open('ma', 'maria');
  await fireEvent.press(await screen.findByLabelText('Reviews tab'));
  await fireEvent.press(await screen.findByLabelText('Review menu'));
  await fireEvent.press(screen.getByLabelText('Edit'));
  expect(await screen.findByTestId('write-review-sheet')).toBeTruthy();
});
