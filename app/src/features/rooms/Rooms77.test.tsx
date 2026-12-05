import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';
import { publishRoomEvent } from '../../realtime/roomEvents';

const mockMic = { setMuted: jest.fn(), stop: jest.fn(), onLevel: jest.fn(() => () => {}) };
let mockMicFails = false;
jest.mock('../calls/rtc', () => {
  const actual = jest.requireActual('../calls/rtc');
  return {
    ...actual,
    defaultRtc: () => ({
      supportsSpeaker: false,
      getMic: async () => {
        if (mockMicFails) throw new actual.MicError('denied');
        return mockMic;
      },
      createPeer: () => ({ createOffer: async () => ({ type: 'offer', sdp: 'o' }), handleOffer: async () => ({ type: 'answer', sdp: 'a' }), handleAnswer: async () => {}, addIce: async () => {}, close: () => {} }),
      setSpeaker: () => {},
    }),
  };
});

const face = (id: number, name: string) => ({
  userId: id, displayName: name, username: name.toLowerCase(), avatar: { initials: name.slice(0, 2).toUpperCase(), color: '#7986cb' }, country: 'ES', gender: null, age: null,
});
const ME = face(1, 'Karthick');
const MARIA = face(2, 'Maria');
const KENJI = face(3, 'Kenji');
type M = { user: ReturnType<typeof face>; role: string; handRaised: boolean; joinedAt: string; muted?: boolean; muteLocked?: boolean };
const member = (f: ReturnType<typeof face>, role: string, extra: Partial<M> = {}, sec = 0): M => ({
  user: f, role, handRaised: false, joinedAt: new Date(Date.UTC(2026, 11, 4, 10, 0, sec)).toISOString(), ...extra,
});

function detail(members: M[], over: Record<string, unknown> = {}) {
  const mine = members.find((m) => m.user.userId === 1);
  const seatCount = members.filter((m) => m.role !== 'WATCHER').length;
  return {
    id: 7, topic: 'Spanish coffee', language: 'es', joinPolicy: 'FOLLOWING', state: 'LIVE', autoAccept: false, voice: true, host: MARIA,
    myRole: mine?.role ?? null, seatCount, watcherCount: members.length - seatCount, createdAt: new Date().toISOString(), members,
    seated: members.filter((m) => m.role !== 'WATCHER').map((m) => ({ userId: m.user.userId, joinedAt: m.joinedAt })), iceServers: [], ...over,
  };
}

const item = (over: Record<string, unknown> = {}) => ({
  id: 7, topic: 'Spanish coffee', language: 'es', host: MARIA, seatCount: 3, watcherCount: 0, joinPolicy: 'FOLLOWING', voice: true, firstFaces: [MARIA], ...over,
});

interface World {
  room: ReturnType<typeof detail>;
  calls: string[];
  bodies: Record<string, unknown>;
}

async function openRooms(w: World, rooms: unknown[] = [item()]) {
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const fetchFn = jest.fn(async (url: string, init?: { method?: string; body?: string }) => {
    const method = init?.method ?? 'GET';
    const path = url.replace('http://x', '');
    w.calls.push(`${method} ${path}`);
    if (init?.body) w.bodies[`${method} ${path}`] = JSON.parse(init.body);
    const ok = (body: unknown, status = 200) => new Response(body === undefined ? '' : JSON.stringify(body), { status });
    if (path === '/api/users/me') return ok({ id: 1, username: 'karthick', nativeLang: 'en', learningLangs: ['es'] });
    if (path.startsWith('/api/rooms?paged=true')) return ok({ items: rooms, page: 0, hasMore: false });
    if (method === 'POST' && path === '/api/rooms') return ok(w.room, 201);
    if (path.endsWith('/join')) return ok(w.room);
    if (path.match(/^\/api\/rooms\/\d+\/messages/) && method === 'GET') return ok({ items: [], nextBefore: null });
    if (path.match(/^\/api\/rooms\/\d+$/)) return ok(w.room);
    if (method === 'POST' && path.startsWith('/api/rooms/')) return ok(undefined, 204);
    return ok([]);
  });
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  await fireEvent.press(await screen.findByLabelText('Party'));
}

const world = (members: M[], over: Record<string, unknown> = {}): World => ({ room: detail(members, over), calls: [], bodies: {} });
const enter = async () => fireEvent.press(await screen.findByLabelText('Join Spanish coffee'));

beforeEach(() => {
  mockMicFails = false;
  mockMic.setMuted.mockClear();
});

test('New room: Voice + chat is the default, the switch and the network note show', async () => {
  const w = world([member(ME, 'HOST')], { myRole: 'HOST', host: ME });
  await openRooms(w);
  await fireEvent.press(await screen.findByLabelText('Start a party'));
  expect(screen.getByLabelText('Voice + chat').props.accessibilityState.selected).toBe(true);
  expect(screen.getByLabelText('Everyone').props.accessibilityState.disabled).toBe(false);
  expect(screen.getByTestId('network-note')).toBeTruthy();
  expect(screen.getByText('People who can talk')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Topic'), 'Coffee');
  await fireEvent(screen.getByLabelText('Let people in without asking'), 'valueChange', true);
  await fireEvent.press(screen.getByLabelText('Start party'));
  await waitFor(() => expect(w.bodies['POST /api/rooms']).toEqual({ topic: 'Coffee', language: 'es', joinPolicy: 'FOLLOWING', voice: true }));
  await waitFor(() => expect(w.bodies['POST /api/rooms/7/auto-accept']).toEqual({ enabled: true }));
});

test('New room: a voice party can be open to Everyone, the host accepts each person and auto-accept is off', async () => {
  const w = world([member(ME, 'HOST')], { myRole: 'HOST', host: ME });
  await openRooms(w);
  await fireEvent.press(await screen.findByLabelText('Start a party'));
  await fireEvent(screen.getByLabelText('Let people in without asking'), 'valueChange', true);
  await fireEvent.press(screen.getByLabelText('Everyone'));
  expect(screen.getByLabelText('Everyone').props.accessibilityState.selected).toBe(true);
  expect(screen.getByLabelText('Let people in without asking').props.disabled).toBe(true);
  expect(screen.getByText(/You accept each person/)).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Topic'), 'Coffee');
  await fireEvent.press(screen.getByLabelText('Start party'));
  await waitFor(() => expect(w.bodies['POST /api/rooms']).toEqual({ topic: 'Coffee', language: 'es', joinPolicy: 'EVERYONE', voice: true }));
  expect(w.bodies['POST /api/rooms/7/auto-accept']).toBeUndefined();
});

test('New room: Chat only allows Everyone and hides the voice parts', async () => {
  const w = world([member(ME, 'HOST')], { myRole: 'HOST', host: ME, voice: false });
  await openRooms(w);
  await fireEvent.press(await screen.findByLabelText('Start a party'));
  await fireEvent.press(screen.getByLabelText('Chat only'));
  expect(screen.getByLabelText('Everyone').props.accessibilityState.disabled).toBe(false);
  expect(screen.queryByTestId('network-note')).toBeNull();
  expect(screen.queryByLabelText('Let people in without asking')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Everyone'));
  await fireEvent.changeText(screen.getByLabelText('Topic'), 'Coffee');
  await fireEvent.press(screen.getByLabelText('Start party'));
  await waitFor(() => expect(w.bodies['POST /api/rooms']).toEqual({ topic: 'Coffee', language: 'es', joinPolicy: 'EVERYONE', voice: false }));
});

test('before you join a voice party: network address note and "you join as a listener"', async () => {
  await openRooms(world([member(MARIA, 'HOST')]));
  await fireEvent.press(await screen.findByLabelText('Open party Spanish coffee'));
  expect(await screen.findByTestId('room-preview')).toBeTruthy();
  expect(screen.getByTestId('network-note')).toBeTruthy();
  expect(screen.getByText('You join as a listener. Raise a hand to talk.')).toBeTruthy();
});

test('a joiner waits: seats and chat, a Waiting for the host card, no mic', async () => {
  await openRooms(world([member(MARIA, 'HOST'), member(KENJI, 'MEMBER', {}, 2), member(ME, 'WATCHER', {}, 5)], { myRole: 'WATCHER' }));
  await enter();
  expect(await screen.findByTestId('waiting-card')).toBeTruthy();
  expect(screen.getByText('Waiting for the host')).toBeTruthy();
  expect(screen.queryByTestId('mic-button')).toBeNull();
  expect(screen.queryByLabelText('Raise hand')).toBeNull();
  expect(screen.getByPlaceholderText('Waiting to be let in…')).toBeTruthy();
  expect(screen.getAllByTestId('seat')).toHaveLength(2);
});

test('the host sees every waiter with an Accept chip, and Decline in the drawer', async () => {
  const members = [member(ME, 'HOST'), member(MARIA, 'WATCHER', {}, 4), member(KENJI, 'WATCHER', {}, 5)];
  const w = world(members, { myRole: 'HOST', host: ME });
  await openRooms(w);
  await enter();
  expect(await screen.findAllByTestId('waiting-face')).toHaveLength(2);
  expect(screen.getByText('Waiting · 2')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Waiting Kenji'));
  await fireEvent.press(await screen.findByLabelText('Decline'));
  await waitFor(() => expect(w.calls).toContain('POST /api/rooms/7/members/3/decline'));
  await fireEvent.press(screen.getByLabelText('Accept Maria'));
  await waitFor(() => expect(w.calls).toContain('POST /api/rooms/7/members/2/accept'));
  await fireEvent(screen.getByLabelText('Let people in without asking'), 'valueChange', true);
  await waitFor(() => expect(w.bodies['POST /api/rooms/7/auto-accept']).toEqual({ enabled: true }));
});

test('a seated person has a mic button: mute and unmute call the API and flip the red slash', async () => {
  const w = world([member(MARIA, 'HOST'), member(ME, 'MEMBER', {}, 3)], { myRole: 'MEMBER' });
  await openRooms(w);
  await enter();
  const mic = await screen.findByTestId('mic-button');
  expect(mic.props.accessibilityLabel).toBe('Mute');
  await fireEvent.press(mic);
  await waitFor(() => expect(w.calls).toContain('POST /api/rooms/7/me/mute'));
  expect(screen.getByTestId('mic-button').props.accessibilityLabel).toBe('Unmute');
  expect(screen.getByTestId('mic-off-badge')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('mic-button'));
  await waitFor(() => expect(w.calls).toContain('POST /api/rooms/7/me/unmute'));
  expect(screen.queryByTestId('mic-off-badge')).toBeNull();
});

test('mic refused: I stay muted and the card offers Open Settings with the reason', async () => {
  mockMicFails = true;
  const w = world([member(MARIA, 'HOST'), member(ME, 'MEMBER', {}, 3)], { myRole: 'MEMBER' });
  await openRooms(w);
  await enter();
  expect(await screen.findByTestId('mic-denied-card')).toBeTruthy();
  expect(screen.getByText(/So you can talk in the party/)).toBeTruthy();
  expect(screen.getByLabelText('Open Settings')).toBeTruthy();
  await waitFor(() => expect(w.calls).toContain('POST /api/rooms/7/me/mute'));
  expect(screen.getByTestId('mic-button').props.accessibilityLabel).toBe('Unmute');
});

test('the host mutes someone, mutes and locks, and unmutes from the person sheet', async () => {
  const w = world([member(ME, 'HOST'), member(KENJI, 'MEMBER', {}, 2)], { myRole: 'HOST', host: ME });
  await openRooms(w);
  await enter();
  await fireEvent.press(await screen.findByLabelText('Seat Kenji'));
  await fireEvent.press(within(screen.getByTestId('drawer-actions')).getByLabelText('Mute'));
  await waitFor(() => expect(w.bodies['POST /api/rooms/7/members/3/mute']).toEqual({ lock: false }));
  await fireEvent.press(await screen.findByLabelText('Seat Kenji'));
  await fireEvent.press(screen.getByLabelText('Mute and lock'));
  await waitFor(() => expect(w.bodies['POST /api/rooms/7/members/3/mute']).toEqual({ lock: true }));
  w.room = detail([member(ME, 'HOST'), member(KENJI, 'MEMBER', { muted: true, muteLocked: true }, 2)], { myRole: 'HOST', host: ME });
  await act(async () => publishRoomEvent({ type: 'room.mic', roomId: 7, data: { userId: 3, muted: true, locked: true, byUserId: 1 } }));
  await fireEvent.press(await screen.findByLabelText('Seat Kenji'));
  expect(within(screen.getByTestId('drawer-actions')).queryByLabelText('Mute')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Unlock and unmute'));
  await waitFor(() => expect(w.calls).toContain('POST /api/rooms/7/members/3/unmute'));
});

test('a plain member sees no mute rows in the person sheet', async () => {
  await openRooms(world([member(MARIA, 'HOST'), member(KENJI, 'MEMBER', {}, 2), member(ME, 'MEMBER', {}, 3)], { myRole: 'MEMBER' }));
  await enter();
  await fireEvent.press(await screen.findByLabelText('Seat Kenji'));
  expect(within(screen.getByTestId('drawer-actions')).queryByLabelText('Mute')).toBeNull();
});

test('"Maria muted you" shows with Unmute; a lock shows a grey mic and "Muted by host"', async () => {
  const w = world([member(MARIA, 'HOST'), member(ME, 'MEMBER', {}, 3)], { myRole: 'MEMBER' });
  await openRooms(w);
  await enter();
  await screen.findByTestId('mic-button');
  w.room = detail([member(MARIA, 'HOST'), member(ME, 'MEMBER', { muted: true }, 3)], { myRole: 'MEMBER' });
  await act(async () => publishRoomEvent({ type: 'room.mic', roomId: 7, data: { userId: 1, muted: true, locked: false, byUserId: 2 } }));
  expect(await screen.findByText('Maria muted you')).toBeTruthy();
  await fireEvent.press(within(screen.getByTestId('muted-card')).getByLabelText('Unmute'));
  await waitFor(() => expect(w.calls).toContain('POST /api/rooms/7/me/unmute'));
  await waitFor(() => expect(screen.queryByText('Maria muted you')).toBeNull());
  w.room = detail([member(MARIA, 'HOST'), member(ME, 'MEMBER', { muted: true, muteLocked: true }, 3)], { myRole: 'MEMBER' });
  await act(async () => publishRoomEvent({ type: 'room.mic', roomId: 7, data: { userId: 1, muted: true, locked: true, byUserId: 2 } }));
  expect(await screen.findByTestId('muted-by-host')).toBeTruthy();
  expect(screen.queryByText('Maria muted you')).toBeNull();
  expect(screen.getByTestId('mic-button').props.accessibilityState.disabled).toBe(true);
  expect(screen.getByTestId('mic-button').props.accessibilityLabel).toBe('Muted by host');
});

test('chat-only room: a muted person cannot type and sees "You are muted"; no mic button', async () => {
  await openRooms(world([member(MARIA, 'HOST'), member(ME, 'MEMBER', { muted: true }, 3)], { myRole: 'MEMBER', voice: false }), [item({ voice: false })]);
  await enter();
  const field = await screen.findByPlaceholderText('You are muted');
  expect(field.props.editable).toBe(false);
  expect(screen.queryByTestId('mic-button')).toBeNull();
});

test('minimise leaves a bar on every tab with the mic and Leave; tapping the bar returns to the room', async () => {
  const w = world([member(MARIA, 'HOST'), member(ME, 'MEMBER', {}, 3)], { myRole: 'MEMBER' });
  await openRooms(w);
  await enter();
  await fireEvent.press(await screen.findByLabelText('Minimise party'));
  expect(await screen.findByTestId('room-bar')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Home'));
  expect(screen.getByTestId('room-bar')).toBeTruthy();
  expect(screen.getByLabelText('Mute')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Return to party Spanish coffee'));
  expect(await screen.findByTestId('room-screen')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Minimise party'));
  await fireEvent.press(screen.getByLabelText('Leave party'));
  await waitFor(() => expect(w.calls).toContain('POST /api/rooms/7/leave'));
  await waitFor(() => expect(screen.queryByTestId('room-bar')).toBeNull());
});
