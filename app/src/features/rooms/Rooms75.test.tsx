import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';
import { publishRoomEvent } from '../../realtime/roomEvents';

const face = (id: number, name: string) => ({
  userId: id, displayName: name, username: name.toLowerCase(), avatar: { initials: name.slice(0, 2).toUpperCase(), color: '#7986cb' }, country: 'ES', gender: null, age: null,
});
const ME = face(1, 'Karthick');
const MARIA = face(2, 'Maria');
const member = (f: ReturnType<typeof face>, role: string, handRaised = false) => ({ user: f, role, handRaised, joinedAt: '2026-12-04T10:00:00Z' });

function detail(over: Record<string, unknown> = {}) {
  const members = (over.members as ReturnType<typeof member>[]) ?? [member(MARIA, 'HOST'), member(ME, 'MEMBER')];
  const seatCount = members.filter((m) => m.role !== 'WATCHER').length;
  return {
    id: 7, topic: 'Spanish coffee', language: 'es', joinPolicy: 'EVERYONE', state: 'LIVE', autoAccept: false, host: MARIA,
    myRole: 'MEMBER', seatCount, watcherCount: members.length - seatCount, createdAt: new Date().toISOString(), ...over, members,
  };
}

const item = (id: number, over: Record<string, unknown> = {}) => ({
  id, topic: `Room ${id}`, language: 'es', host: MARIA, seatCount: 3, watcherCount: 0, joinPolicy: 'EVERYONE', firstFaces: [MARIA], ...over,
});

interface World {
  rooms: Record<string, unknown>[];
  room: ReturnType<typeof detail>;
  messages: Record<string, unknown>[];
  joinError?: { status: number; code: string; error: string };
  getError?: { status: number; code: string; error: string };
  calls: string[];
  bodies: Record<string, unknown>;
}

async function openRooms(w: World) {
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const fetchFn = jest.fn(async (url: string, init?: { method?: string; body?: string }) => {
    const method = init?.method ?? 'GET';
    const path = url.replace('http://x', '');
    w.calls.push(`${method} ${path}`);
    if (init?.body) w.bodies[`${method} ${path}`] = JSON.parse(init.body);
    const ok = (body: unknown, status = 200) => new Response(body === undefined ? '' : JSON.stringify(body), { status });
    if (path === '/api/users/me') return ok({ id: 1, username: 'karthick', nativeLang: 'en', learningLangs: ['es'] });
    if (path.startsWith('/api/rooms?paged=true')) {
      const page = Number(/page=(\d+)/.exec(path)?.[1] ?? 0);
      const slice = w.rooms.slice(page * 20, page * 20 + 20);
      return ok({ items: slice, page, hasMore: (page + 1) * 20 < w.rooms.length });
    }
    if (method === 'POST' && path === '/api/rooms') return ok({ ...w.room, topic: (w.bodies['POST /api/rooms'] as { topic: string }).topic, myRole: 'HOST' }, 201);
    if (path.endsWith('/join') && w.joinError) return ok({ error: w.joinError.error, code: w.joinError.code }, w.joinError.status);
    if (path.endsWith('/join')) return ok(w.room);
    if (path.match(/^\/api\/rooms\/\d+\/messages/) && method === 'GET') return ok({ items: w.messages, nextBefore: null });
    if (path.match(/^\/api\/rooms\/\d+\/messages/) && method === 'POST') {
      return ok({ id: 99, roomId: 7, senderId: 1, sender: ME, body: (w.bodies[`POST ${path}`] as { body: string }).body, clientId: 'c', createdAt: new Date().toISOString() }, 201);
    }
    if (path.match(/^\/api\/rooms\/\d+$/) && w.getError) return ok({ error: w.getError.error, code: w.getError.code }, w.getError.status);
    if (path.match(/^\/api\/rooms\/\d+$/)) return ok(w.room);
    if (method === 'POST' && path.startsWith('/api/rooms/')) return ok(undefined, 204);
    if (path.startsWith('/api/users/presence')) return ok({});
    return ok([]);
  });
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  await fireEvent.press(await screen.findByLabelText('Rooms'));
}

const world = (over: Partial<World> = {}): World => ({ rooms: [item(7)], room: detail(), messages: [], calls: [], bodies: {}, ...over });

test('Rooms tab shows cards with Join, Watch and Full, and a Start a room button', async () => {
  await openRooms(world({ rooms: [item(7), item(8, { seatCount: 10, watcherCount: 2 }), item(9, { seatCount: 10, watcherCount: 10 })] }));
  expect(await screen.findByText('Room 7')).toBeTruthy();
  expect(screen.getByLabelText('Join Room 7')).toBeTruthy();
  expect(screen.getByLabelText('Watch Room 8')).toBeTruthy();
  expect(screen.getByLabelText('Full Room 9')).toBeTruthy();
  expect(screen.getByText('3/10')).toBeTruthy();
  expect(screen.getByLabelText('Start a room')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Chats'));
  expect(await screen.findByLabelText('New chat')).toBeTruthy();
  expect(screen.queryByTestId('rooms-switch')).toBeNull();
  expect(screen.queryByLabelText('Start a room')).toBeNull();
});

test('the Rooms list loads 20 at a time and fetches the next page on scroll', async () => {
  const w = world({ rooms: Array.from({ length: 25 }, (_, i) => item(100 + i)) });
  await openRooms(w);
  await screen.findByText('Room 100');
  expect(screen.getAllByTestId('room-card')).toHaveLength(20);
  expect(w.calls.filter((c) => c.includes('/api/rooms?paged=true'))).toEqual(['GET /api/rooms?paged=true&page=0']);
  await fireEvent(screen.getByTestId('rooms-flat'), 'endReached');
  await waitFor(() => expect(w.calls).toContain('GET /api/rooms?paged=true&page=1'));
  await waitFor(() => expect(screen.getByTestId('rooms-flat').props.data).toHaveLength(25));
  await fireEvent(screen.getByTestId('rooms-flat'), 'endReached');
  expect(w.calls.filter((c) => c.includes('page=2'))).toHaveLength(0);
});

test('Join opens the room: seats, host crown, free seats, and chat', async () => {
  const w = world({ messages: [{ id: 1, roomId: 7, senderId: 2, sender: MARIA, body: 'Hola a todos', clientId: null, createdAt: '2026-12-04T10:00:00Z' }] });
  await openRooms(w);
  await fireEvent.press(await screen.findByLabelText('Join Room 7'));
  expect(await screen.findByTestId('room-screen')).toBeTruthy();
  expect(w.calls).toContain('POST /api/rooms/7/join');
  expect(screen.getAllByTestId('seat')).toHaveLength(2);
  expect(screen.getAllByTestId('seat-free')).toHaveLength(8);
  expect(screen.getAllByTestId('crown')).toHaveLength(1);
  expect(await screen.findByText(/Hola a todos/)).toBeTruthy();
  expect(screen.queryByLabelText('Raise hand')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Room message'), 'Buenos días');
  await fireEvent.press(screen.getByLabelText('Send'));
  await waitFor(() => expect(w.bodies['POST /api/rooms/7/messages']).toMatchObject({ body: 'Buenos días' }));
  expect(await screen.findByText(/Buenos días/)).toBeTruthy();
});

test('a live message event shows in the chat; a leave button closes the room', async () => {
  const w = world();
  await openRooms(w);
  await fireEvent.press(await screen.findByLabelText('Join Room 7'));
  await screen.findByTestId('room-screen');
  await act(async () => publishRoomEvent({ type: 'room.message', roomId: 7, data: { message: { id: 5, roomId: 7, senderId: 2, sender: MARIA, body: 'Live hello', clientId: null, createdAt: new Date().toISOString() } } }));
  expect(await screen.findByText(/Live hello/)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Leave'));
  await waitFor(() => expect(w.calls).toContain('POST /api/rooms/7/leave'));
  await waitFor(() => expect(screen.queryByTestId('room-screen')).toBeNull());
});

test('watcher cannot type, sees the waiting list position and raises a hand', async () => {
  const members = Array.from({ length: 10 }, (_, i) => member(face(10 + i, `P${i}`), i === 0 ? 'HOST' : 'MEMBER')).concat([member(ME, 'WATCHER')]);
  const w = world({ rooms: [item(7, { seatCount: 10, watcherCount: 1 })], room: detail({ members, myRole: 'WATCHER', host: face(10, 'P0') }) });
  await openRooms(w);
  await fireEvent.press(await screen.findByLabelText('Watch Room 7'));
  expect(await screen.findByText('Waiting list 1/10 · you are #1')).toBeTruthy();
  const input = screen.getByLabelText('Room message');
  expect(input.props.editable).toBe(false);
  expect(input.props.placeholder).toBe("Watchers can't type yet");
  expect(screen.queryByLabelText('Send')).toBeNull();
  expect(screen.getAllByTestId('seat')).toHaveLength(10);
  expect(screen.getByTestId('room-subtitle').props.children).toMatch(/you are watching/);
  await fireEvent.press(screen.getByLabelText('Raise hand'));
  await waitFor(() => expect(w.calls).toContain('POST /api/rooms/7/raise-hand'));
});

test('host sees "wants to join" with Accept, then "Seat free: accept" when a seat opens', async () => {
  const noor = face(30, 'Noor');
  const full = Array.from({ length: 10 }, (_, i) => member(i === 0 ? ME : face(10 + i, `P${i}`), i === 0 ? 'HOST' : 'MEMBER')).concat([member(noor, 'WATCHER', true)]);
  const w = world({ room: detail({ members: full, myRole: 'HOST', host: ME }) });
  await openRooms(w);
  await fireEvent.press(await screen.findByLabelText('Join Room 7'));
  expect(await screen.findByText('Noor wants to join')).toBeTruthy();
  w.room = detail({ members: full.filter((m) => m.user.userId !== 11), myRole: 'HOST', host: ME });
  await act(async () => publishRoomEvent({ type: 'room.member_left', roomId: 7, data: { userId: 11 } }));
  expect(await screen.findByText('Seat free: accept Noor?')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Accept Noor'));
  await waitFor(() => expect(w.calls).toContain('POST /api/rooms/7/members/30/accept'));
});

test('host waiting list: accept, decline, auto-accept toggle', async () => {
  const noor = face(30, 'Noor');
  const eva = face(31, 'Eva');
  const members = [member(ME, 'HOST'), member(MARIA, 'MEMBER'), member(noor, 'WATCHER', true), member(eva, 'WATCHER', true)];
  const w = world({ room: detail({ members, myRole: 'HOST', host: ME }) });
  await openRooms(w);
  await fireEvent.press(await screen.findByLabelText('Join Room 7'));
  await fireEvent.press(await screen.findByLabelText('Waiting list 2'));
  expect(await screen.findAllByTestId('waiting-row')).toHaveLength(2);
  await fireEvent.press(screen.getByLabelText('Decline Eva'));
  await waitFor(() => expect(w.calls).toContain('POST /api/rooms/7/members/31/decline'));
  await fireEvent.press(screen.getByLabelText('Accept Noor'));
  await waitFor(() => expect(w.calls).toContain('POST /api/rooms/7/members/30/accept'));
  await fireEvent(screen.getByLabelText('Auto-accept first in line'), 'valueChange', true);
  await waitFor(() => expect(w.bodies['POST /api/rooms/7/auto-accept']).toEqual({ enabled: true }));
});

test('tap-a-person sheet: host gets co-host, remove, report; a member gets profile, report, block', async () => {
  const w = world({ room: detail({ members: [member(ME, 'HOST'), member(MARIA, 'MEMBER')], myRole: 'HOST', host: ME }) });
  await openRooms(w);
  await fireEvent.press(await screen.findByLabelText('Join Room 7'));
  await fireEvent.press(await screen.findByLabelText('Seat Maria'));
  expect(screen.getByLabelText('View profile')).toBeTruthy();
  expect(screen.getByLabelText('Make co-host')).toBeTruthy();
  expect(screen.getByLabelText('Remove from room')).toBeTruthy();
  expect(screen.getByLabelText('Report')).toBeTruthy();
  expect(screen.queryByLabelText('Block')).toBeNull();
  expect(screen.queryByLabelText('Make listener')).toBeNull();
  expect(screen.getByLabelText('Mute Maria')).toBeTruthy();
  expect(screen.queryByLabelText(/Mute and lock/)).toBeNull();
  await fireEvent.press(screen.getByLabelText('Remove from room'));
  await waitFor(() => expect(w.calls).toContain('POST /api/rooms/7/members/2/remove'));
});

test('a plain member sees view profile, report and block; report sends the reason', async () => {
  const w = world();
  await openRooms(w);
  await fireEvent.press(await screen.findByLabelText('Join Room 7'));
  await fireEvent.press(await screen.findByLabelText('Seat Maria'));
  expect(screen.queryByLabelText('Make co-host')).toBeNull();
  expect(screen.queryByLabelText('Remove from room')).toBeNull();
  expect(screen.getByLabelText('Block')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Report'));
  await fireEvent.press(await screen.findByLabelText('Rude or bullying'));
  await fireEvent.press(screen.getByLabelText('Report'));
  await waitFor(() => expect(w.bodies['POST /api/rooms/7/report']).toEqual({ reason: 'rude', memberId: 2 }));
});

test('removed shows the removed screen and ends at Back to Rooms; the ended room shows "This room ended"', async () => {
  const w = world();
  await openRooms(w);
  await fireEvent.press(await screen.findByLabelText('Join Room 7'));
  await screen.findByTestId('room-screen');
  await act(async () => publishRoomEvent({ type: 'room.removed', roomId: 7, data: { userId: 1 } }));
  expect(await screen.findByText('You were removed')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Back to Rooms'));
  await waitFor(() => expect(screen.queryByText('You were removed')).toBeNull());

  await fireEvent.press(await screen.findByLabelText('Join Room 7'));
  await screen.findByTestId('room-screen');
  await act(async () => publishRoomEvent({ type: 'room.ended', roomId: 7, data: {} }));
  expect(await screen.findByText('This room ended')).toBeTruthy();
});

test('joining a room where I was removed opens the removed screen', async () => {
  const gone = { status: 403, code: 'REMOVED', error: 'You were removed from this room' };
  const w = world({ joinError: gone, getError: gone });
  await openRooms(w);
  await fireEvent.press(await screen.findByLabelText('Join Room 7'));
  expect(await screen.findByText('You were removed')).toBeTruthy();
  expect(screen.getByText(/can't join this room again/)).toBeTruthy();
});

test('a join the server refuses shows its text on the card', async () => {
  const w = world({ rooms: [item(7, { joinPolicy: 'FOLLOWING' })], joinError: { status: 403, code: 'NOT_ALLOWED', error: 'The host only lets in people they follow' } });
  await openRooms(w);
  await fireEvent.press(await screen.findByLabelText('Join Room 7'));
  expect(await screen.findByText('The host only lets in people they follow')).toBeTruthy();
  expect(screen.queryByTestId('room-screen')).toBeNull();
});

test('tapping a card for a room I am already in opens the room, not the join screen', async () => {
  const w = world({ room: detail({ myRole: 'HOST' }) });
  await openRooms(w);
  await fireEvent.press(await screen.findByLabelText('Open room Room 7'));
  expect(await screen.findByTestId('room-screen')).toBeTruthy();
  expect(screen.queryByTestId('room-preview')).toBeNull();
});

test('tapping a card opens the before-you-join screen without a network address note', async () => {
  const w = world({ room: detail({ myRole: null }) });
  await openRooms(w);
  await fireEvent.press(await screen.findByLabelText('Open room Room 7'));
  expect(await screen.findByTestId('room-preview')).toBeTruthy();
  expect(screen.queryByText(/network address/i)).toBeNull();
  await fireEvent.press(screen.getByLabelText('Join room'));
  expect(await screen.findByTestId('room-screen')).toBeTruthy();
});

test('Start a room: topic, language, who can join, then the room opens with me as host', async () => {
  const w = world({ room: detail({ members: [member(ME, 'HOST')], myRole: 'HOST', host: ME }) });
  await openRooms(w);
  await fireEvent.press(await screen.findByLabelText('Start a room'));
  expect(await screen.findByTestId('new-room')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Chat only'));
  expect(screen.getByLabelText('Start room').props.accessibilityState.disabled).toBe(true);
  await fireEvent.changeText(screen.getByLabelText('Topic'), 'Coffee chat');
  await fireEvent.press(screen.getByLabelText('People I follow'));
  await fireEvent.press(screen.getByLabelText('Start room'));
  await waitFor(() => expect(w.bodies['POST /api/rooms']).toEqual({ topic: 'Coffee chat', language: 'es', joinPolicy: 'FOLLOWING', voice: false }));
  expect(await screen.findByTestId('room-screen')).toBeTruthy();
  expect(screen.getByLabelText('End room')).toBeTruthy();
});
