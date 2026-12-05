import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';

const av = (i: string) => ({ initials: i, color: '#777777' });
const me = { id: 1, username: 'karthick', displayName: 'Karthick', nativeLang: 'ta', learningLangs: ['en'], country: 'India', avatar: av('KA'), interests: [], followersCount: 2, followingCount: 1 };

function server(translate: (body: any) => any = (b) => ({ translated: `EN: ${b.text}`, isTranslated: true, reason: null })) {
  const users: Record<number, any> = {
    2: { id: 2, username: 'luna', displayName: 'Luna', avatar: av('LU'), country: 'Spain', nativeLang: 'es', learningLangs: ['en'], interests: ['Music'], intro: 'Hola, I love cats', age: 27, followersCount: 3, followingCount: 2, isFollowing: false, isBlockedByMe: false, canReview: false, myReview: null },
    3: { id: 3, username: 'maria', displayName: 'Maria', avatar: av('MA'), country: 'Spain', nativeLang: 'es', learningLangs: [], interests: [], intro: null, followersCount: 11, followingCount: 3, isFollowing: true, isBlockedByMe: false, canReview: true, myReview: null },
    4: { id: 4, username: 'kenji', displayName: 'Kenji', avatar: av('KE'), country: 'Japan', nativeLang: 'ja', learningLangs: [], interests: [], intro: 'Konnichiwa', followersCount: 0, followingCount: 0, isFollowing: false, isBlockedByMe: false, canReview: false, myReview: null },
  };
  const reviews: Record<number, any[]> = {
    3: [4, 5, 6, 7].map((n) => ({ id: n, reviewerId: 4, reviewerName: 'Kenji', reviewerAvatar: av('KE'), stars: 4, text: `review ${n}`, createdAt: `2026-11-0${n}T10:00:00Z` })),
    2: [],
    1: [{ id: 20, reviewerId: 2, reviewerName: 'Luna', reviewerAvatar: av('LU'), stars: 5, text: 'Kind', createdAt: '2026-11-10T10:00:00Z' }],
  };
  const calls: { url: string; method: string; body?: any }[] = [];
  const fetchFn = jest.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const path = url.replace('http://x', '');
    calls.push({ url: path, method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    let m;
    if (path === '/api/translate' && method === 'POST') {
      const r = translate(JSON.parse(String(init?.body)));
      return json(r, r.status ?? 200);
    }
    if ((m = path.match(/^\/api\/users\/(\d+)\/presence$/))) return json({ online: m[1] === '2', lastSeenAt: null });
    if (path === '/api/users/me') return json(me);
    if (path === '/api/users/me/following') return json([]);
    if (path === '/api/users/discover') return json([]);
    if (path.startsWith('/api/users/search')) return json([{ id: 2, username: 'luna', displayName: 'Luna' }, { id: 3, username: 'maria', displayName: 'Maria' }]);
    if (path === '/api/conversations?paged=true' && method === 'GET') {
      return json([{ id: 9, otherUser: { id: 4, username: 'kenji', displayName: 'Kenji', country: 'Japan' }, lastMessage: null, updatedAt: '2026-12-01T10:00:00Z' }, { id: 8, otherUser: { id: 3, username: 'maria', displayName: 'Maria' }, lastMessage: null, updatedAt: '2026-12-02T10:00:00Z' }]);
    }
    if (path === '/api/conversations' && method === 'POST') return json({ id: 7 }, 201);
    if (/^\/api\/conversations\/\d+\/messages/.test(path)) return json([]);
    if ((m = path.match(/^\/api\/users\/(\d+)$/))) {
      const id = Number(m[1]);
      const u = id === 1 ? { ...me, followersCount: 2, followingCount: 1, reviewCount: reviews[1].length, averageStars: 5 } : users[id];
      const list = reviews[id] ?? [];
      return json({ ...u, reviewCount: list.length, averageStars: list.length ? Math.round((list.reduce((a, r) => a + r.stars, 0) / list.length) * 10) / 10 : null });
    }
    if ((m = path.match(/^\/api\/users\/(\d+)\/follow$/))) {
      const u = users[Number(m[1])];
      u.isFollowing = method === 'POST';
      u.followersCount += method === 'POST' ? 1 : -1;
      return json({ userId: u.id, following: u.isFollowing });
    }
    if ((m = path.match(/^\/api\/users\/(\d+)\/followers/))) {
      const id = Number(m[1]);
      const base = [{ id: 1, username: 'karthick', displayName: 'Karthick', avatar: av('KA'), country: 'India' }];
      return json(id === 2 && users[2].isFollowing ? base : id === 2 ? [] : [{ id: 4, username: 'kenji', displayName: 'Kenji' }]);
    }
    if ((m = path.match(/^\/api\/users\/(\d+)\/following/))) return json([{ id: 3, username: 'maria', displayName: 'Maria' }]);
    if ((m = path.match(/^\/api\/users\/(\d+)\/reviews/))) {
      const size = Number(new URL(url).searchParams.get('size'));
      return json((reviews[Number(m[1])] ?? []).slice(0, size));
    }
    if ((m = path.match(/^\/api\/users\/(\d+)\/review$/)) && method === 'PUT') {
      const id = Number(m[1]);
      const b = JSON.parse(String(init?.body));
      const r = { id: 99, reviewerId: 1, reviewerName: 'Karthick', reviewerAvatar: av('KA'), stars: b.stars, text: b.text, createdAt: '2026-12-03T10:00:00Z' };
      reviews[id] = [r, ...reviews[id].filter((x) => x.id !== 99)];
      users[id].myReview = r;
      return json(r);
    }
    if (path.endsWith('/block')) return json({ blocked: true });
    if (path.endsWith('/report')) return json({ id: 1 }, 201);
    return json([]);
  }) as unknown as jest.Mock;
  return { fetchFn, calls };
}

async function start(tab?: string, translate?: (body: any) => any) {
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const s = server(translate);
  const api = new ApiClient(store, 'http://x', s.fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  if (tab) await fireEvent.press(await screen.findByLabelText(tab));
  return s;
}

async function searchAndOpen(term: string, username: string) {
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

test('Luna profile shows flag, age, languages, interests, About card, counts and reviews', async () => {
  await start('Chats');
  await searchAndOpen('lu', 'luna');
  expect(await screen.findByText('@luna')).toBeTruthy();
  expect(screen.getByTestId('profile-facts').props.children).toMatch(/🇪🇸 ES/);
  expect(screen.getByTestId('languages-card')).toBeTruthy();
  expect(screen.getByTestId('interests-card')).toBeTruthy();
  expect(screen.getByTestId('about-card')).toBeTruthy();
  await fireEvent.press(await screen.findByLabelText('Reviews tab'));
  expect(screen.getByText('Hola, I love cats')).toBeTruthy();
  expect(screen.getByLabelText('Translate About')).toBeTruthy();
  expect(screen.getByTestId('chip-speak')).toBeTruthy();
  expect(screen.getByText('🎵 Music')).toBeTruthy();
  expect(screen.getAllByText('Reviews').length).toBe(1);
  expect(screen.getByText('No reviews yet.')).toBeTruthy();
  expect(screen.getByText('Say Hi')).toBeTruthy();
});

test('Follow raises Followers by one, the list shows Karthick, tapping Karthick opens Me', async () => {
  await start('Chats');
  await searchAndOpen('lu', 'luna');
  await fireEvent.press(await screen.findByText('Follow'));
  await waitFor(() => expect(screen.getByTestId('followers-count').props.children).toBe(4));
  await fireEvent.press(screen.getByLabelText('Followers list'));
  expect(await screen.findByLabelText('Open Karthick profile')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Open Karthick profile'));
  expect(await screen.findByLabelText('Settings')).toBeTruthy();
  expect(screen.queryByTestId('other-profile')).toBeNull();
});

test('Following tab lists people and tapping one opens their profile', async () => {
  await start('Chats');
  await searchAndOpen('lu', 'luna');
  await fireEvent.press(await screen.findByLabelText('Following list'));
  await fireEvent.press(await screen.findByLabelText('Open Maria profile'));
  expect(await screen.findByText(/@maria/)).toBeTruthy();
});

test('Write a text review: Submit puts it on top and raises the count, no stars anywhere', async () => {
  const s = await start('Chats');
  await searchAndOpen('ma', 'maria');
  await fireEvent.press(await screen.findByLabelText('Reviews tab'));
  expect(await screen.findByText('4 reviews')).toBeTruthy();
  expect(screen.queryByText('4.0')).toBeNull();
  expect(screen.queryByLabelText('5 stars')).toBeNull();
  expect(screen.getAllByTestId('review-row')).toHaveLength(3);
  await fireEvent.press(screen.getByText('Write a review'));
  const submit = await screen.findByRole('button', { name: 'Submit' });
  expect(submit.props.accessibilityState.disabled).toBe(true);
  expect(screen.queryByLabelText('5 stars')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Your review'), 'Great teacher');
  await fireEvent.press(screen.getByRole('button', { name: 'Submit' }));
  expect(await screen.findByText('Great teacher')).toBeTruthy();
  expect(s.calls.find((c) => c.method === 'PUT')?.body).toEqual({ text: 'Great teacher' });
  expect(await screen.findByText('5 reviews')).toBeTruthy();
  expect(screen.getAllByTestId('review-row')[0]).toHaveTextContent(/Karthick.*Great teacher/);
  expect(screen.getByText('Edit your review')).toBeTruthy();
});

test('review text stops at 300 characters', async () => {
  await start('Chats');
  await searchAndOpen('ma', 'maria');
  await fireEvent.press(await screen.findByLabelText('Reviews tab'));
  await fireEvent.press(await screen.findByText('Write a review'));
  await fireEvent.changeText(await screen.findByLabelText('Your review'), 'x'.repeat(400));
  expect(screen.getByText('300/300')).toBeTruthy();
});

test('See all opens the full review list', async () => {
  await start('Chats');
  await searchAndOpen('ma', 'maria');
  await fireEvent.press(await screen.findByLabelText('Reviews tab'));
  await fireEvent.press(await screen.findByLabelText('See all reviews'));
  expect(await screen.findByTestId('all-reviews-sheet')).toBeTruthy();
  await waitFor(() => expect(screen.getAllByTestId('review-row')).toHaveLength(4));
});

test('tapping a reviewer opens that profile', async () => {
  await start('Chats');
  await searchAndOpen('ma', 'maria');
  await fireEvent.press(await screen.findByLabelText('Reviews tab'));
  await fireEvent.press((await screen.findAllByLabelText('Open Kenji profile'))[0]);
  expect(await screen.findByText(/@kenji/)).toBeTruthy();
});

test('Chats: tapping Kenji avatar opens the Kenji profile sheet', async () => {
  await start('Chats');
  await fireEvent.press(await screen.findByLabelText('Open Kenji profile'));
  expect(await screen.findByText(/@kenji/)).toBeTruthy();
  expect(screen.getByTestId('profile-sheet')).toBeTruthy();
});

test('Chat with Maria: tapping the header name opens the Maria profile', async () => {
  await start('Chats');
  await fireEvent.press((await screen.findAllByTestId('chat-row'))[0]);
  await fireEvent.press(await screen.findByLabelText('Open Maria profile'));
  expect(await screen.findByText(/@maria/)).toBeTruthy();
});

test('more -> Report -> reason -> Submit shows Reported', async () => {
  const s = await start('Chats');
  await searchAndOpen('lu', 'luna');
  await fireEvent.press(await screen.findByLabelText('More'));
  await fireEvent.press(screen.getByLabelText('Report'));
  await fireEvent.press(screen.getByLabelText('Harassment or abuse'));
  await fireEvent.changeText(screen.getByLabelText('Add details (optional)'), 'test');
  await fireEvent.press(screen.getByRole('button', { name: 'Submit Report' }));
  expect(await screen.findByText('Reported')).toBeTruthy();
  expect(s.calls.find((c) => c.url.endsWith('/report'))?.body).toEqual({ reason: 'Harassment or abuse: test' });
});

test('Report without a reason asks for one and sends nothing', async () => {
  const s = await start('Chats');
  await searchAndOpen('lu', 'luna');
  await fireEvent.press(await screen.findByLabelText('More'));
  await fireEvent.press(screen.getByLabelText('Report'));
  await fireEvent.press(screen.getByRole('button', { name: 'Submit Report' }));
  expect(await screen.findByText('Pick a reason first.')).toBeTruthy();
  expect(s.calls.some((c) => c.url.endsWith('/report'))).toBe(false);
});

test('Report sheet: Block Luna asks to confirm, then hides Say Hi', async () => {
  const s = await start('Chats');
  await searchAndOpen('lu', 'luna');
  await fireEvent.press(await screen.findByLabelText('More'));
  await fireEvent.press(screen.getByLabelText('Report'));
  await fireEvent.press(screen.getByRole('button', { name: 'Block Luna' }));
  await fireEvent.press(await screen.findByText('Confirm block'));
  await waitFor(() => expect(screen.queryByText('Say Hi')).toBeNull());
  expect(s.calls.some((c) => c.url.endsWith('/block') && c.method === 'POST')).toBe(true);
});

test('more -> Block -> confirm hides Say Hi', async () => {
  const s = await start('Chats');
  await searchAndOpen('lu', 'luna');
  await fireEvent.press(await screen.findByLabelText('More'));
  await fireEvent.press(screen.getByLabelText('Block'));
  expect(screen.getByText('Say Hi')).toBeTruthy();
  await fireEvent.press(await screen.findByText('Confirm block'));
  await waitFor(() => expect(screen.queryByText('Say Hi')).toBeNull());
  expect(s.calls.some((c) => c.url.endsWith('/block') && c.method === 'POST')).toBe(true);
});

test('Say Hi opens the chat sheet and Back returns to the profile', async () => {
  await start('Chats');
  await searchAndOpen('lu', 'luna');
  await fireEvent.press(await screen.findByText('Say Hi'));
  expect(await screen.findByTestId('chat-sheet')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Back'));
  expect(await screen.findByTestId('other-profile')).toBeTruthy();
});

test('Me shows follower lists and my reviews', async () => {
  await start('Me');
  await fireEvent.press(await screen.findByLabelText('Reviews tab'));
  expect((await screen.findAllByText('Reviews')).length).toBe(1);
  expect(await screen.findByText('Kind')).toBeTruthy();
  expect(screen.queryByText('Write a review')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Followers list'));
  expect(await screen.findByTestId('user-list-sheet')).toBeTruthy();
  await fireEvent.press(await screen.findByLabelText('Open Kenji profile'));
  expect(await screen.findByText(/@kenji/)).toBeTruthy();
});

test('About: the icon calls the API with my language and shows the translation under the original; the fold arrow hides it and the icon brings it back without a new request', async () => {
  const s = await start('Chats');
  await searchAndOpen('lu', 'luna');
  await fireEvent.press(await screen.findByLabelText('Translate About'));
  expect(await screen.findByText('EN: Hola, I love cats')).toBeTruthy();
  expect(screen.getByText('Translated by AI')).toBeTruthy();
  expect(screen.getByText('Hola, I love cats')).toBeTruthy();
  expect(s.calls.find((c) => c.url === '/api/translate')?.body).toEqual({ text: 'Hola, I love cats', lang: 'ta' });
  await fireEvent.press(screen.getByLabelText('Hide translation'));
  expect(screen.queryByText('EN: Hola, I love cats')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Translate About'));
  expect(screen.getByText('EN: Hola, I love cats')).toBeTruthy();
  expect(s.calls.filter((c) => c.url === '/api/translate')).toHaveLength(1);
});

test('About: the daily limit shows the limit card, a server error shows the error card', async () => {
  await start('Chats', () => ({ status: 429, code: 'DAILY_LIMIT', limit: 10000 }));
  await searchAndOpen('lu', 'luna');
  await fireEvent.press(await screen.findByLabelText('Translate About'));
  expect(await screen.findByTestId('limit-card')).toBeTruthy();
});

test('About: a 503 shows the error card', async () => {
  await start('Chats', () => ({ status: 503 }));
  await searchAndOpen('lu', 'luna');
  await fireEvent.press(await screen.findByLabelText('Translate About'));
  expect(await screen.findByTestId('error-card')).toBeTruthy();
});

test('About: the chip opens the language page, a pick translates again into that language', async () => {
  const s = await start('Chats');
  await searchAndOpen('lu', 'luna');
  await fireEvent.press(await screen.findByLabelText('Translate About'));
  await screen.findByText('EN: Hola, I love cats');
  await fireEvent.press(screen.getByLabelText('Change language'));
  expect(await screen.findByText('Use for everything')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('French'));
  await waitFor(() => expect(s.calls.filter((c) => c.url === '/api/translate').map((c) => c.body.lang)).toEqual(['ta', 'fr']));
  expect(screen.queryByTestId('translate-language-page')).toBeNull();
});

test('About: no translate icon on my own profile', async () => {
  await start('Me');
  expect(screen.queryByLabelText('Translate About')).toBeNull();
});

test('profile avatar shows the green online dot while the person is online', async () => {
  await start('Chats');
  await searchAndOpen('lu', 'luna');
  expect(await screen.findByTestId('avatar-online')).toBeTruthy();
});
