import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));

const maria = { id: 2, displayName: 'Maria Garcia', username: 'maria', avatar: { initials: 'MG', color: '#123456' }, country: 'ES', gender: 'female', age: 28 };
const alex = { id: 3, displayName: 'Alex Carter', username: 'alex', avatar: { initials: 'AC', color: '#654321' }, country: 'US' };
const mk = (id: number, extra: object = {}) => ({
  id, author: maria, text: `Hola ${id}`, photos: [], lang: 'es', likeCount: 0, likedByMe: false, commentCount: 2, commentsOff: false, mine: false, createdAt: new Date().toISOString(), ...extra,
});
const cm = (id: number, author: object, text: string, extra: object = {}) => ({
  id, momentId: 10, author, text, replyTo: null, likeCount: 0, likedByMe: false, mine: false, canDelete: false, createdAt: new Date().toISOString(), ...extra,
});

async function open(feed: object[], comments: object[], pages?: object[][]) {
  let list = [...feed];
  let rows = [...comments];
  const calls: string[] = [];
  const bodies: Record<string, unknown> = {};
  const fetchFn = jest.fn(async (url: string, init?: { method?: string; body?: string }) => {
    const path = url.replace('http://x', '');
    const m = init?.method ?? 'GET';
    calls.push(`${m} ${path}`);
    const ok = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    if (path === '/api/users/me') return ok({ id: 1, username: 'me', nativeLang: 'en' });
    if (path.startsWith('/api/moments?')) return ok({ items: list, nextCursor: null });
    if (/\/api\/moments\/\d+\/comments/.test(path) && m === 'GET') {
      if (pages) return ok({ items: path.includes('cursor=c2') ? pages[1] : pages[0], nextCursor: path.includes('cursor=c2') ? null : 'c2' });
      return ok({ items: rows, nextCursor: null });
    }
    if (/\/api\/moments\/\d+\/comments$/.test(path) && m === 'POST') {
      bodies.comment = JSON.parse(init!.body!);
      const made = cm(500, { ...maria, id: 1, displayName: 'Me', username: 'me' }, (bodies.comment as { text: string }).text, { mine: true, canDelete: true });
      rows = [...rows, made];
      return ok(made, 201);
    }
    if (/\/api\/comments\/\d+\/like$/.test(path)) return ok({ likeCount: m === 'POST' ? 1 : 0, likedByMe: m === 'POST' });
    if (/\/api\/comments\/\d+$/.test(path) && m === 'DELETE') return new Response(null, { status: 204 });
    if (/\/api\/comments\/\d+\/report$/.test(path)) {
      bodies.report = JSON.parse(init!.body!);
      return new Response(null, { status: 204 });
    }
    if (/\/api\/users\/\d+\/block$/.test(path)) return ok({ userId: 3, blocked: true });
    if (/\/api\/moments\/\d+$/.test(path) && m === 'DELETE') {
      list = list.filter((x) => (x as { id: number }).id !== Number(path.split('/').pop()));
      return new Response(null, { status: 204 });
    }
    if (/\/api\/moments\/\d+$/.test(path) && m === 'PATCH') return ok({});
    if (path === '/api/translate') return ok({ translated: 'Translated!', isTranslated: true });
    return ok([]);
  });
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  await fireEvent.press(await screen.findByLabelText('Moments'));
  await screen.findByText('Hola 10');
  await fireEvent.press(screen.getByLabelText('Comments'));
  return { calls, bodies };
}

const kenji = { ...maria, id: 4, displayName: 'Kenji Sato', username: 'kenji' };

test('tapping the comment count opens the moment with comments oldest first', async () => {
  await open([mk(10)], [cm(1, kenji, 'First one'), cm(2, alex, 'Second one')]);
  expect(await screen.findByText('First one')).toBeTruthy();
  const rows = screen.getAllByTestId('comment-row');
  expect(within(rows[0]).getByText('First one')).toBeTruthy();
  expect(within(rows[1]).getByText('Second one')).toBeTruthy();
  expect(screen.getByLabelText('Add a comment')).toBeTruthy();
});

test('tapping the moment text opens it too', async () => {
  const feed = [mk(10)];
  await open(feed, []);
  await fireEvent.press(screen.getByLabelText('Back'));
  await fireEvent.press(screen.getByLabelText('Open moment'));
  expect(await screen.findByLabelText('Add a comment')).toBeTruthy();
  expect(await screen.findByTestId('comments-empty')).toBeTruthy();
});

test('load more adds the next page', async () => {
  await open([mk(10)], [], [[cm(1, kenji, 'Page one')], [cm(2, alex, 'Page two')]]);
  await screen.findByText('Page one');
  await fireEvent.press(screen.getByLabelText('Load more comments'));
  expect(await screen.findByText('Page two')).toBeTruthy();
  expect(screen.queryByLabelText('Load more comments')).toBeNull();
});

test('like a comment is optimistic, heart turns red with 1', async () => {
  const { calls } = await open([mk(10)], [cm(1, kenji, 'Nice')]);
  await screen.findByText('Nice');
  await fireEvent.press(screen.getByLabelText('Like comment'));
  expect(screen.getByTestId('comment-like-count')).toHaveTextContent('1');
  expect(screen.getByTestId('icon-heart')).toBeTruthy();
  await waitFor(() => expect(calls).toContain('POST /api/comments/1/like'));
});

test('reply shows Replying to and sends replyToId, count goes up', async () => {
  const { bodies } = await open([mk(10)], [cm(1, kenji, 'Hi there')]);
  await screen.findByText('Hi there');
  await fireEvent.press(screen.getByLabelText('Reply to Kenji Sato'));
  expect(screen.getByTestId('replying-to')).toHaveTextContent('Replying to Kenji Sato');
  await fireEvent.changeText(screen.getByLabelText('Add a comment'), 'Thanks!');
  await fireEvent.press(screen.getByLabelText('Send comment'));
  expect(await screen.findByText('Thanks!')).toBeTruthy();
  expect(bodies.comment).toEqual({ text: 'Thanks!', replyToId: 1 });
  expect(screen.queryByTestId('replying-to')).toBeNull();
  expect(screen.getByTestId('comment-count')).toHaveTextContent('3');
});

test('long-press menu for someone else: Report and Block, no Delete', async () => {
  await open([mk(10)], [cm(1, alex, 'Buy now')]);
  await fireEvent(await screen.findByLabelText('Comment by Alex Carter'), 'longPress');
  for (const l of ['Like', 'Reply', 'Copy', 'Translate', 'Report comment', 'Block Alex Carter']) expect(within(screen.getByTestId('comment-menu')).getByLabelText(l)).toBeTruthy();
  expect(screen.queryByLabelText('Delete')).toBeNull();
});

test('my own comment shows Delete but not Report or Block', async () => {
  await open([mk(10)], [cm(1, maria, 'Mine', { mine: true, canDelete: true })]);
  await fireEvent(await screen.findByLabelText('Comment by Maria Garcia'), 'longPress');
  expect(screen.getByLabelText('Delete')).toBeTruthy();
  expect(screen.queryByLabelText('Report comment')).toBeNull();
  expect(screen.queryByLabelText(/^Block /)).toBeNull();
});

test('a translate icon sits next to other people\'s comments, tap translates, and my own comment has none', async () => {
  await open([mk(10)], [cm(1, alex, 'Hola'), cm(2, kenji, 'Mine', { mine: true, canDelete: true })]);
  await screen.findByText('Mine');
  expect(screen.getAllByLabelText('Translate comment')).toHaveLength(1);
  await fireEvent.press(screen.getByLabelText('Translate comment'));
  expect(await screen.findByText('Translated!')).toBeTruthy();
  expect(screen.getByText('Hola')).toBeTruthy();
  expect(screen.getByText('Translated by AI')).toBeTruthy();
});

test('translate in the menu shows the translation', async () => {
  await open([mk(10)], [cm(1, alex, 'Hola')]);
  await fireEvent(await screen.findByLabelText('Comment by Alex Carter'), 'longPress');
  await fireEvent.press(within(screen.getByTestId('comment-menu')).getByLabelText('Translate'));
  expect(await screen.findByText('Translated!')).toBeTruthy();
});

test('report: pick Spam, comment disappears, toast thanks', async () => {
  const { calls, bodies } = await open([mk(10)], [cm(1, alex, 'Buy now'), cm(2, kenji, 'Stay')]);
  await fireEvent(await screen.findByLabelText('Comment by Alex Carter'), 'longPress');
  await fireEvent.press(screen.getByLabelText('Report comment'));
  expect(screen.getByLabelText('Hate speech')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Spam or scam'));
  await fireEvent.press(screen.getByLabelText('Report'));
  await waitFor(() => expect(screen.queryByText('Buy now')).toBeNull());
  expect(calls).toContain('POST /api/comments/1/report');
  expect(bodies.report).toEqual({ reason: 'spam' });
  expect(screen.getByTestId('toast')).toHaveTextContent("Thanks, we'll look at it");
  expect(screen.getByText('Stay')).toBeTruthy();
});

test('block: confirm sheet, then all comments of that person vanish', async () => {
  const { calls } = await open([mk(10)], [cm(1, alex, 'One'), cm(2, kenji, 'Keep'), cm(3, alex, 'Two')]);
  await fireEvent((await screen.findAllByLabelText('Comment by Alex Carter'))[0], 'longPress');
  await fireEvent.press(screen.getByLabelText('Block Alex Carter'));
  expect(screen.getByText('Block Alex Carter?')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Block'));
  await waitFor(() => expect(screen.queryByText('One')).toBeNull());
  expect(screen.queryByText('Two')).toBeNull();
  expect(screen.getByText('Keep')).toBeTruthy();
  expect(calls).toContain('POST /api/users/3/block');
});

test('delete a comment on my moment: Cancel keeps it, Delete removes it', async () => {
  const { calls } = await open([mk(10, { mine: true })], [cm(1, alex, 'Spammy', { canDelete: true })]);
  await fireEvent(await screen.findByLabelText('Comment by Alex Carter'), 'longPress');
  await fireEvent.press(screen.getByLabelText('Delete'));
  expect(screen.getByText('Delete this comment?')).toBeTruthy();
  expect(screen.getByText("You can't undo this.")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Cancel'));
  expect(screen.getByText('Spammy')).toBeTruthy();
  expect(calls).not.toContain('DELETE /api/comments/1');
  await fireEvent(screen.getByLabelText('Comment by Alex Carter'), 'longPress');
  await fireEvent.press(screen.getByLabelText('Delete'));
  await fireEvent.press(screen.getByLabelText('Delete'));
  await waitFor(() => expect(screen.queryByText('Spammy')).toBeNull());
  expect(calls).toContain('DELETE /api/comments/1');
});

test('delete my moment asks first; Cancel keeps it, Delete removes it', async () => {
  const { calls } = await open([mk(10, { mine: true })], []);
  await fireEvent.press(screen.getByLabelText('Moment options'));
  await fireEvent.press(screen.getByLabelText('Delete'));
  expect(screen.getByText('Delete this moment?')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Cancel'));
  expect(calls).not.toContain('DELETE /api/moments/10');
  expect(screen.getByLabelText('Add a comment')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Moment options'));
  await fireEvent.press(screen.getByLabelText('Delete'));
  await fireEvent.press(screen.getByLabelText('Delete'));
  await waitFor(() => expect(calls).toContain('DELETE /api/moments/10'));
  await waitFor(() => expect(screen.queryByText('Hola 10')).toBeNull());
});

test('comments off replaces the input with a note', async () => {
  await open([mk(10, { commentsOff: true })], [cm(1, kenji, 'Old')]);
  expect(await screen.findByText('Comments are turned off')).toBeTruthy();
  expect(screen.queryByLabelText('Add a comment')).toBeNull();
});
