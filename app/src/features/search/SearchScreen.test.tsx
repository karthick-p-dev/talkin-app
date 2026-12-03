import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';

const ana = { id: 2, username: 'ana', displayName: 'Ana Lima' };

async function openSearch(status: Record<string, number> = {}) {
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const fetchFn = jest.fn(async (url: string, init?: RequestInit) => {
    const m = init?.method ?? 'GET';
    if (url.endsWith('/api/users/me')) return new Response(JSON.stringify({ id: 1, username: 'me', nativeLang: 'ta' }));
    if (/\/api\/users\/2$/.test(url)) return new Response(JSON.stringify({ ...ana, nativeLang: 'pt', learningLangs: [], interests: [], followersCount: 3, followingCount: 1, isFollowing: false, reviewCount: 0, averageStars: null, canReview: false }));
    if (url.includes('/api/users/search')) return new Response(JSON.stringify(status.search ? { error: 'x' } : [ana]), { status: status.search ?? 200 });
    if (url.endsWith('/block')) return new Response('{}', { status: status.block ?? 200 });
    if (url.endsWith('/report')) return new Response('{}', { status: status.report ?? 201 });
    if (url.endsWith('/follow')) return new Response('{}', { status: status.follow ?? 200 });
    if (m === 'POST' && url.endsWith('/api/conversations')) return new Response(JSON.stringify({ id: 7 }), { status: 201 });
    return new Response('[]');
  }) as unknown as jest.Mock;
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  await fireEvent.press(await screen.findByText('Search'));
  return fetchFn;
}

const searchCalls = (f: jest.Mock) => f.mock.calls.filter((c) => String(c[0]).includes('/api/users/search'));
const hit = (f: jest.Mock, suffix: string) => f.mock.calls.find((c) => String(c[0]).endsWith(suffix));

async function openAna(f: jest.Mock) {
  await fireEvent.changeText(screen.getByLabelText('Search people'), 'an');
  await act(async () => {
    jest.advanceTimersByTime(300);
  });
  await fireEvent.press(await screen.findByLabelText('Open ana'));
  return f;
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('search waits 300 ms and sends one request for the last text', async () => {
  const f = await openSearch();
  const field = screen.getByLabelText('Search people');
  await fireEvent.changeText(field, 'a');
  await fireEvent.changeText(field, 'an');
  await act(async () => {
    jest.advanceTimersByTime(299);
  });
  expect(searchCalls(f)).toHaveLength(0);
  await act(async () => {
    jest.advanceTimersByTime(1);
  });
  await waitFor(() => expect(searchCalls(f)).toHaveLength(1));
  expect(searchCalls(f)[0][0]).toBe('http://x/api/users/search?q=an');
  expect(await screen.findByText('Ana Lima')).toBeTruthy();
});

test('search failure shows an error', async () => {
  const f = await openSearch({ search: 500 });
  await fireEvent.changeText(screen.getByLabelText('Search people'), 'an');
  await act(async () => {
    jest.advanceTimersByTime(300);
  });
  expect(await screen.findByText('Could not search. Try again.')).toBeTruthy();
  expect(f).toBeDefined();
});

test('profile: follow then unfollow call the endpoints', async () => {
  const f = await openAna(await openSearch());
  await fireEvent.press(await screen.findByText('Follow'));
  await fireEvent.press(await screen.findByRole('button', { name: 'Following' }));
  await screen.findByText('Follow');
  expect(hit(f, '/api/users/2/follow')[1].method).toBe('POST');
  expect(f.mock.calls.filter((c) => c[1]?.method === 'DELETE')).toHaveLength(1);
});

test('profile: follow failure shows an error', async () => {
  await openAna(await openSearch({ follow: 500 }));
  await fireEvent.press(await screen.findByText('Follow'));
  expect(await screen.findByText('Could not update follow. Try again.')).toBeTruthy();
});

test('profile: Say Hi opens the chat', async () => {
  const f = await openAna(await openSearch());
  await fireEvent.press(await screen.findByText('Say Hi'));
  await waitFor(() => expect(screen.getByLabelText('Back')).toBeTruthy());
  const created = f.mock.calls.find((c) => c[1]?.method === 'POST' && String(c[0]).endsWith('/api/conversations'));
  expect(JSON.parse(created[1].body)).toEqual({ userId: 2 });
});

test('menu: block calls the endpoint', async () => {
  const f = await openAna(await openSearch());
  await fireEvent.press(await screen.findByLabelText('More'));
  await fireEvent.press(screen.getByText('Block'));
  await fireEvent.press(await screen.findByText('Confirm block'));
  expect(await screen.findByText('Ana Lima is blocked.')).toBeTruthy();
  expect(hit(f, '/api/users/2/block')[1].method).toBe('POST');
});

test('menu: block failure shows an error', async () => {
  await openAna(await openSearch({ block: 500 }));
  await fireEvent.press(await screen.findByLabelText('More'));
  await fireEvent.press(screen.getByText('Block'));
  await fireEvent.press(await screen.findByText('Confirm block'));
  expect(await screen.findByText('Could not block. Try again.')).toBeTruthy();
});

test('menu: report sends the reason', async () => {
  const f = await openAna(await openSearch());
  await fireEvent.press(await screen.findByLabelText('More'));
  await fireEvent.press(screen.getByText('Report'));
  await fireEvent.press(screen.getByLabelText('Spam or scam'));
  await fireEvent.changeText(screen.getByLabelText('Add details (optional)'), 'spam');
  await fireEvent.press(screen.getByText('Submit Report'));
  expect(await screen.findByText('Reported')).toBeTruthy();
  expect(JSON.parse(hit(f, '/api/users/2/report')[1].body)).toEqual({ reason: 'Spam or scam: spam' });
});

test('menu: report failure shows an error', async () => {
  await openAna(await openSearch({ report: 500 }));
  await fireEvent.press(await screen.findByLabelText('More'));
  await fireEvent.press(screen.getByText('Report'));
  await fireEvent.press(screen.getByLabelText('Underage user'));
  await fireEvent.press(screen.getByText('Submit Report'));
  expect(await screen.findByText('Could not send the report. Try again.')).toBeTruthy();
});

test('rows have an inline Follow that toggles, and the opened user lands in Recent', async () => {
  const f = await openSearch();
  await fireEvent.changeText(screen.getByLabelText('Search people'), 'an');
  await act(async () => {
    jest.advanceTimersByTime(300);
  });
  await fireEvent.press(await screen.findByText('Follow'));
  expect(await screen.findByText('Following')).toBeTruthy();
  expect(hit(f, '/api/users/2/follow')[1].method).toBe('POST');
  await fireEvent.press(screen.getByText('Following'));
  await screen.findByText('Follow');
  await fireEvent.press(screen.getByLabelText('Open ana'));
  await fireEvent.press(await screen.findByLabelText('Back'));
  await fireEvent.press(screen.getByLabelText('Cancel'));
  expect(await screen.findByText('RECENT')).toBeTruthy();
  expect(screen.getByText('@ana')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Remove ana'));
  expect(screen.queryByText('RECENT')).toBeNull();
});
