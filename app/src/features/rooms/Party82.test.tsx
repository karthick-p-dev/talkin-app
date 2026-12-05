import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';
import { MemoryPrefsStore } from '../../prefs';
import { publishRoomEvent } from '../../realtime/roomEvents';
import { timeLeftText } from './roomText';

const face = (id: number, name: string) => ({
  userId: id, displayName: name, username: name.toLowerCase(), avatar: { initials: name.slice(0, 2).toUpperCase(), color: '#7986cb' }, country: 'ES', gender: null, age: null,
});
const ME = face(1, 'Karthick');
const MARIA = face(2, 'Maria');
const member = (f: ReturnType<typeof face>, role: string, handRaised = false) => ({ user: f, role, handRaised, joinedAt: '2026-12-04T10:00:00Z' });

const inMinutes = (m: number) => new Date(Date.now() + m * 60000 + 20000).toISOString();

function detail(over: Record<string, unknown> = {}) {
  const members = (over.members as ReturnType<typeof member>[]) ?? [member(MARIA, 'HOST'), member(ME, 'MEMBER')];
  const seatCount = members.filter((m) => m.role !== 'WATCHER').length;
  return {
    id: 7, topic: 'Spanish coffee', language: 'es', joinPolicy: 'EVERYONE', state: 'LIVE', autoAccept: false, host: MARIA,
    myRole: 'MEMBER', seatCount, watcherCount: members.length - seatCount, createdAt: new Date().toISOString(), endsAt: inMinutes(45), ...over, members,
  };
}

const DANGER = '#FF3B30';
let room = detail();
const calls: string[] = [];

async function openParty(prefs = new MemoryPrefsStore()) {
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const fetchFn = jest.fn(async (url: string, init?: { method?: string }) => {
    const method = init?.method ?? 'GET';
    const path = url.replace('http://x', '');
    calls.push(`${method} ${path}`);
    const ok = (body: unknown, status = 200) => new Response(body === undefined ? '' : JSON.stringify(body), { status });
    if (path === '/api/users/me') return ok({ id: 1, username: 'karthick', nativeLang: 'en', learningLangs: ['es'] });
    if (path.startsWith('/api/rooms?paged=true')) return ok({ items: [{ id: 7, topic: 'Spanish coffee', language: 'es', host: MARIA, seatCount: 2, watcherCount: 0, joinPolicy: 'EVERYONE', firstFaces: [MARIA] }], page: 0, hasMore: false });
    if (path.endsWith('/join')) return ok(room);
    if (path.match(/^\/api\/rooms\/\d+\/messages/)) return ok({ items: [], nextBefore: null });
    if (path.match(/^\/api\/rooms\/\d+$/)) return ok(room);
    if (method === 'POST' && path.startsWith('/api/rooms/')) return ok(undefined, 204);
    if (path.match(/^\/api\/users\/\d+$/)) return ok({ id: 2, username: 'maria', displayName: 'Maria', nativeLang: 'es', learningLangs: ['en'], interests: ['Music'], intro: 'Hola', momentCount: 3, reviewCount: 2, isFollowing: false });
    if (path.startsWith('/api/users/presence')) return ok({});
    return ok([]);
  });
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} prefsStore={prefs} />);
  await fireEvent.press(await screen.findByLabelText('Party'));
}

const enter = async () => fireEvent.press(await screen.findByLabelText('Join Spanish coffee'));

beforeEach(() => {
  room = detail();
  calls.length = 0;
});

test('timeLeftText counts whole minutes down', () => {
  expect(timeLeftText(59 * 60000 + 59000)).toBe('59 min left');
  expect(timeLeftText(5 * 60000)).toBe('5 min left');
  expect(timeLeftText(30000)).toBe('Less than 1 min left');
  expect(timeLeftText(0)).toBe('Ending now');
});

test('the party shows the time left under the title', async () => {
  await openParty();
  await enter();
  expect(await screen.findByText('45 min left')).toBeTruthy();
  expect(screen.queryByTestId('expiring-card')).toBeNull();
});

test('new party screen says a party lasts up to 1 hour', async () => {
  await openParty();
  await fireEvent.press(await screen.findByLabelText('Start a party'));
  expect(screen.getByText('A party lasts up to 1 hour')).toBeTruthy();
  expect(screen.getByText('New party')).toBeTruthy();
});

test('at 5 minutes the time turns red and a card says the party ends in 5 minutes', async () => {
  room = detail({ endsAt: inMinutes(4) });
  await openParty();
  await enter();
  expect(await screen.findByText('4 min left')).toBeTruthy();
  expect(StyleSheet.flatten(screen.getByTestId('party-time').props.style).color).toBe(DANGER);
  expect(await screen.findByText('This party ends in 5 minutes')).toBeTruthy();
});

test('room.expiring shows the red card and the new end time', async () => {
  await openParty();
  await enter();
  await screen.findByText('45 min left');
  expect(screen.queryByText('This party ends in 5 minutes')).toBeNull();
  await act(async () => publishRoomEvent({ type: 'room.expiring', roomId: 7, data: { endsAt: inMinutes(5) } }));
  expect(await screen.findByText('This party ends in 5 minutes')).toBeTruthy();
  expect(screen.getByText('5 min left')).toBeTruthy();
});

test('room.ended with time_up shows the 1-hour limit message', async () => {
  await openParty();
  await enter();
  await screen.findByTestId('room-screen');
  await act(async () => publishRoomEvent({ type: 'room.ended', roomId: 7, data: { reason: 'time_up' } }));
  expect(await screen.findByText('This party ended: the 1-hour limit was reached')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Back to Party'));
});

test('room.ended for another reason keeps the plain message', async () => {
  await openParty();
  await enter();
  await screen.findByTestId('room-screen');
  await act(async () => publishRoomEvent({ type: 'room.ended', roomId: 7, data: {} }));
  expect(await screen.findByText('This party ended')).toBeTruthy();
});

test('party rules: the sheet shows on the first entry only, Got it closes it, and the pinned card reopens it', async () => {
  const prefs = new MemoryPrefsStore();
  await openParty(prefs);
  await enter();
  expect(await screen.findByTestId('party-rules-sheet')).toBeTruthy();
  expect(screen.getByText('Be kind. Everyone is here to practise and make friends.')).toBeTruthy();
  expect(screen.getByText('2. No sexual talk, nudity or sexual requests.')).toBeTruthy();
  expect(screen.getByTestId('rules-card')).toBeTruthy();
  expect(screen.getByText('Be kind. No harassment or sexual talk. Tap Party rules to read more.')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Got it'));
  expect(screen.queryByTestId('party-rules-sheet')).toBeNull();
  await waitFor(async () => expect((await prefs.get()).partyRulesSeen).toBe(true));
  await fireEvent.press(screen.getByLabelText('Party rules'));
  expect(await screen.findByTestId('party-rules-sheet')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Got it'));
});

test('party rules: a person who saw them before does not see the sheet, but still has the pinned card', async () => {
  const prefs = new MemoryPrefsStore({ notifyMessages: true, notifyFollowers: true, writeTo: 'their', showYouWrote: true, partyRulesSeen: true });
  await openParty(prefs);
  await enter();
  expect(await screen.findByTestId('rules-card')).toBeTruthy();
  expect(screen.queryByTestId('party-rules-sheet')).toBeNull();
});

test('waiting faces scroll in a horizontal row for everyone, with the title and a hand', async () => {
  const faces = Array.from({ length: 6 }, (_, i) => face(20 + i, `Guest${i}`));
  room = detail({ members: [member(MARIA, 'HOST'), member(ME, 'MEMBER'), ...faces.map((f, i) => member(f, 'WATCHER', i === 1))] });
  await openParty(new MemoryPrefsStore({ notifyMessages: true, notifyFollowers: true, writeTo: 'their', showYouWrote: true, partyRulesSeen: true }));
  await enter();
  expect(await screen.findByText('Waiting · 6')).toBeTruthy();
  expect(screen.getByTestId('waiting-row').props.horizontal).toBe(true);
  expect(screen.getAllByTestId('waiting-face')).toHaveLength(6);
  expect(screen.getAllByTestId('hand-up')).toHaveLength(1);
  expect(screen.queryByLabelText('Accept Guest1')).toBeNull();
});

test('a member opens a waiting face in the drawer and closes it back to the party', async () => {
  room = detail({ members: [member(MARIA, 'HOST'), member(ME, 'MEMBER'), member(face(21, 'Noor'), 'WATCHER', true)] });
  await openParty(new MemoryPrefsStore({ notifyMessages: true, notifyFollowers: true, writeTo: 'their', showYouWrote: true, partyRulesSeen: true }));
  await enter();
  await fireEvent.press(await screen.findByLabelText('Waiting Noor'));
  expect(await screen.findByTestId('profile-drawer')).toBeTruthy();
  expect(screen.queryByLabelText('Accept')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Close profile'));
  expect(screen.queryByTestId('profile-drawer')).toBeNull();
  expect(screen.getByTestId('room-screen')).toBeTruthy();
});

test('the drawer shows the profile, counts and a working Follow button', async () => {
  await openParty(new MemoryPrefsStore({ notifyMessages: true, notifyFollowers: true, writeTo: 'their', showYouWrote: true, partyRulesSeen: true }));
  await enter();
  await fireEvent.press(await screen.findByLabelText('Seat Maria'));
  expect(await screen.findByText('Hola')).toBeTruthy();
  expect(screen.getByTestId('drawer-moments').props.children).toBe(3);
  expect(screen.getByTestId('drawer-reviews').props.children).toBe(2);
  expect(screen.getByText('🎵 Music')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Follow'));
  await waitFor(() => expect(calls).toContain('POST /api/users/2/follow'));
  expect(await screen.findByLabelText('Following')).toBeTruthy();
});
