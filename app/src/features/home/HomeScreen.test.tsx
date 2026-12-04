import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';
import { COUNTRIES } from '../../data/countries';
import { LANGUAGES } from '../../data/languages';

const ana = { id: 2, displayName: 'Ana Lima', username: 'ana', avatar: { initials: 'AL', color: '#123456' }, country: 'MX', age: 29, gender: 'female', nativeLang: 'es', learningLangs: ['en', 'ta'], intro: 'Hello there', online: true, recentActive: true };
const many = (n: number, from = 10) => Array.from({ length: n }, (_, i) => ({ ...ana, id: from + i, displayName: `P${from + i}`, username: `p${from + i}`, recentActive: false }));

async function openHome(opts: { discover?: (url: string) => unknown; discoverStatus?: number; postStatus?: number } = {}) {
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const profile = { id: 1, username: 'me', nativeLang: 'ta' };
  const fetchFn = jest.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/api/users/me')) return new Response(JSON.stringify(profile));
    if (/\/api\/users\/2$/.test(url)) return new Response(JSON.stringify({ ...ana, followersCount: 0, followingCount: 0 }));
    if (url.includes('/api/users/discover')) return new Response(JSON.stringify(opts.discover ? opts.discover(url) : [ana]), { status: opts.discoverStatus ?? 200 });
    if (init?.method === 'POST' && url.endsWith('/api/conversations')) return new Response(JSON.stringify({ id: 7 }), { status: opts.postStatus ?? 201 });
    return new Response('[]');
  }) as unknown as jest.Mock;
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  return fetchFn;
}

const rawDiscoverCalls = (f: jest.Mock) => f.mock.calls.map((c) => c[0] as string).filter((u) => u.includes('/api/users/discover'));
// The seed is random; most tests check the other params, so drop it here.
const discoverCalls = (f: jest.Mock) => rawDiscoverCalls(f).map((u) => u.replace(/seed=\d+&/, ''));
const seedOf = (u: string) => /seed=(\d+)/.exec(u)?.[1];

test('static lists are big enough and have the pairs the design shows', () => {
  expect(LANGUAGES.length).toBeGreaterThanOrEqual(60);
  expect(COUNTRIES.length).toBeGreaterThanOrEqual(240);
  expect(LANGUAGES.find((l) => l.code === 'es')).toMatchObject({ native: 'Español', english: 'Spanish' });
  expect(COUNTRIES.find((c) => c.code === 'DE')).toMatchObject({ english: 'Germany', native: 'Deutschland' });
});

test('Home shows cover cards with Hi, no stories, no Follow, no old tabs', async () => {
  const fetchFn = await openHome();
  expect(await screen.findByText('Ana Lima')).toBeTruthy();
  expect(discoverCalls(fetchFn)[0]).toBe('http://x/api/users/discover?page=0&limit=20');
  expect(screen.getByText('Mexico')).toBeTruthy();
  expect(screen.getByText('Say hi')).toBeTruthy();
  expect(screen.getByText('29')).toBeTruthy();
  expect(screen.getByTestId('gender-age-badge')).toBeTruthy();
  expect(screen.getByTestId('langs-tag')).toHaveTextContent(/^ES\s*EN\s*TA$/);
  // Ana is online now, so the tag says Online (Recent active is for seen in the last 24 h)
  expect(screen.getByTestId('online-tag')).toBeTruthy();
  expect(screen.getByText('Online')).toBeTruthy();
  expect(screen.queryByTestId('recent-tag')).toBeNull();
  expect(screen.getByTestId('avatar-online')).toBeTruthy();
  expect(screen.getByTestId('avatar-flag')).toBeTruthy();
  expect(screen.getByLabelText('Filters')).toBeTruthy();
  expect(screen.getByLabelText('Notifications')).toBeTruthy();
  expect(screen.queryByText('Follow')).toBeNull();
  expect(screen.queryByTestId('stories-row')).toBeNull();
  expect(screen.queryByTestId('story')).toBeNull();
  for (const t of ['Language swap', 'Interests', 'Random']) expect(screen.queryByText(t)).toBeNull();
  expect(screen.queryByTestId('filter-chips')).toBeNull();
});

test('Hi creates the chat and opens it', async () => {
  const fetchFn = await openHome();
  await fireEvent.press(await screen.findByText('Say hi'));
  await waitFor(() => expect(screen.getByTestId('chat-sheet')).toBeTruthy());
  const post = fetchFn.mock.calls.find((c) => c[1]?.method === 'POST' && c[0] === 'http://x/api/conversations');
  expect(JSON.parse(post[1].body)).toEqual({ userId: 2 });
});

test('Hi failure shows an error and stays on Home', async () => {
  await openHome({ postStatus: 500 });
  await fireEvent.press(await screen.findByText('Say hi'));
  expect(await screen.findByText('Could not open the chat. Try again.')).toBeTruthy();
});

test('empty and error states', async () => {
  await openHome({ discover: () => [] });
  expect(await screen.findByText(/No people to show yet/)).toBeTruthy();
});

test('error state', async () => {
  await openHome({ discover: () => ({ error: 'x' }), discoverStatus: 500 });
  expect(await screen.findByText('Could not load people.')).toBeTruthy();
});

test('tapping a card opens the profile and Back returns Home', async () => {
  await openHome();
  await fireEvent.press(await screen.findByLabelText('Open Ana Lima profile'));
  expect(await screen.findByText(/@ana/)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Back'));
  expect(await screen.findByLabelText('Filters')).toBeTruthy();
});

test('filter flow: pick gender, language, country, recent, apply, then remove a chip', async () => {
  const fetchFn = await openHome();
  await fireEvent.press(await screen.findByLabelText('Filters'));
  expect(screen.queryByLabelText('Home')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Gender'));
  for (const g of ['Any', 'Female', 'Male', 'Non-binary']) expect(screen.getByLabelText(g)).toBeTruthy();
  for (const sym of ['⚥', '♀', '♂', '⚧']) expect(screen.getByText(sym)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Female'));
  expect(screen.getByText('♀ Female')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Language'));
  expect(screen.getByText('Any language')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Search languages'), 'esp');
  expect(screen.getByText('Español')).toBeTruthy();
  expect(screen.getByText('Spanish')).toBeTruthy();
  expect(screen.queryByText('French')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Español'));
  expect(screen.getByText('Spanish')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Country'));
  await fireEvent.changeText(screen.getByLabelText('Search countries'), 'spa');
  await fireEvent.press(screen.getByLabelText('Spain'));
  await fireEvent(screen.getByLabelText('Recent active only'), 'valueChange', true);
  await fireEvent.press(screen.getByLabelText('Show people'));
  await waitFor(() => expect(discoverCalls(fetchFn).pop()).toBe('http://x/api/users/discover?gender=female&lang=es&country=ES&recentActive=true&page=0&limit=20'));
  const chips = await screen.findByTestId('filter-chips');
  for (const t of ['♀ Female', 'ES', 'Spain', 'Recent active']) expect(chips).toHaveTextContent(new RegExp(t));
  await fireEvent.press(screen.getByLabelText('Remove Spain'));
  await waitFor(() => expect(discoverCalls(fetchFn).pop()).toBe('http://x/api/users/discover?gender=female&lang=es&recentActive=true&page=0&limit=20'));
  expect(screen.queryByLabelText('Remove Spain')).toBeNull();
});

test('Reset clears the filter page, Back keeps the old filters', async () => {
  const fetchFn = await openHome();
  await fireEvent.press(await screen.findByLabelText('Filters'));
  await fireEvent.press(screen.getByLabelText('Gender'));
  await fireEvent.press(screen.getByLabelText('Male'));
  expect(screen.getByText('♂ Male')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Reset'));
  expect(screen.getByText('⚥ Any')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Show people'));
  await waitFor(() => expect(screen.getByLabelText('Filters')).toBeTruthy());
  expect(screen.queryByTestId('filter-chips')).toBeNull();
  expect(discoverCalls(fetchFn).every((u) => !u.includes('gender'))).toBe(true);
});

test('country page shows flag, English and native names, and Any country', async () => {
  await openHome();
  await fireEvent.press(await screen.findByLabelText('Filters'));
  await fireEvent.press(screen.getByLabelText('Country'));
  expect(screen.getByText('Any country')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Search countries'), 'deutsch');
  expect(screen.getByText('Germany')).toBeTruthy();
  expect(screen.getByText('Deutschland')).toBeTruthy();
});

test('loads 20 at a time and more on scroll', async () => {
  const fetchFn = await openHome({ discover: (u) => (u.includes('page=0') ? many(20) : many(5, 100)) });
  expect(await screen.findByText('P10')).toBeTruthy();
  await fireEvent(screen.getByTestId('people-list'), 'endReached');
  await waitFor(() => expect(discoverCalls(fetchFn)).toContain('http://x/api/users/discover?page=1&limit=20'));
  await fireEvent(screen.getByTestId('people-list'), 'endReached');
  expect(discoverCalls(fetchFn)).toHaveLength(2);
});

test('sends the same seed on every page and when a filter changes', async () => {
  const fetchFn = await openHome({ discover: (u) => (u.includes('page=0') ? many(20) : many(5, 100)) });
  expect(await screen.findByText('P10')).toBeTruthy();
  await fireEvent(screen.getByTestId('people-list'), 'endReached');
  await waitFor(() => expect(rawDiscoverCalls(fetchFn)).toHaveLength(2));
  const [first, second] = rawDiscoverCalls(fetchFn);
  expect(seedOf(first)).toBeTruthy();
  expect(seedOf(second)).toBe(seedOf(first));
  await fireEvent.press(screen.getByLabelText('Filters'));
  await fireEvent.press(screen.getByLabelText('Gender'));
  await fireEvent.press(screen.getByLabelText('Female'));
  await fireEvent.press(screen.getByText('Show people'));
  await waitFor(() => expect(rawDiscoverCalls(fetchFn).pop()).toContain('gender=female'));
  expect(seedOf(rawDiscoverCalls(fetchFn).pop() as string)).toBe(seedOf(first));
});

test('pull to refresh gets a new mix from page 0', async () => {
  const fetchFn = await openHome({ discover: () => many(3) });
  expect(await screen.findByText('P10')).toBeTruthy();
  const before = seedOf(rawDiscoverCalls(fetchFn)[0]);
  const spy = jest.spyOn(Math, 'random').mockReturnValue(0.5);
  try {
    await act(async () => {
      screen.getByTestId('people-list').props.refreshControl.props.onRefresh();
    });
    await waitFor(() => expect(rawDiscoverCalls(fetchFn)).toHaveLength(2));
  } finally {
    spy.mockRestore();
  }
  const after = rawDiscoverCalls(fetchFn)[1];
  expect(after).toContain('page=0');
  expect(seedOf(after)).not.toBe(before);
  expect(await screen.findByText('P10')).toBeTruthy();
});

test('card cover shows up to 3 moment photos with +N, and falls back to initials', async () => {
  await openHome({ discover: () => [
    { ...ana, id: 20, displayName: 'Pia', coverPhotos: ['/api/media/a', '/api/media/b', '/api/media/c'], coverPhotoTotal: 8 },
    { ...ana, id: 21, displayName: 'Noa', coverPhotos: [], coverPhotoTotal: 0 },
  ] });
  await screen.findByText('Pia');
  expect(screen.getAllByTestId('cover-photo')).toHaveLength(3);
  expect(screen.getAllByTestId('cover-photo')[0].props.source).toEqual({ uri: 'http://x/api/media/a' });
  expect(screen.getByTestId('cover-more')).toHaveTextContent('+5');
  expect(screen.getAllByTestId('cover-photos')).toHaveLength(1);
  expect(screen.getAllByText('AL').length).toBeGreaterThan(0);
});

test('non-binary sends gender=other and the gender chip clears it', async () => {
  const fetchFn = await openHome();
  await fireEvent.press(await screen.findByLabelText('Filters'));
  await fireEvent.press(screen.getByLabelText('Gender'));
  await fireEvent.press(screen.getByLabelText('Non-binary'));
  await fireEvent.press(screen.getByLabelText('Show people'));
  await waitFor(() => expect(discoverCalls(fetchFn).pop()).toBe('http://x/api/users/discover?gender=other&page=0&limit=20'));
  await fireEvent.press(await screen.findByLabelText('Remove ⚧ Non-binary'));
  await waitFor(() => expect(discoverCalls(fetchFn).pop()).toBe('http://x/api/users/discover?page=0&limit=20'));
});
