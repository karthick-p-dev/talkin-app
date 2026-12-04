import { ApiClient } from '../../../api/client';
import { RoomDetail, RoomMember } from '../../../api/rooms';
import { publishRoomEvent } from '../../../realtime/roomEvents';
import { LinkState, MicError, PeerHandlers, Rtc } from '../../calls/rtc';
import { CONNECT_TIMEOUT_MS, RoomVoice } from './RoomVoice';

const face = (id: number, name: string) => ({ userId: id, displayName: name, username: name.toLowerCase(), avatar: null, country: null, gender: null, age: null });
const ME = 1;
const T = (n: number) => new Date(Date.UTC(2026, 11, 4, 10, 0, n)).toISOString();
const member = (id: number, name: string, role: RoomMember['role'], sec: number, extra: Partial<RoomMember> = {}): RoomMember => ({
  user: face(id, name), role, handRaised: false, joinedAt: T(sec), ...extra,
});

function detail(members: RoomMember[], over: Partial<RoomDetail> = {}): RoomDetail {
  const mine = members.find((m) => m.user.userId === ME);
  return {
    id: 7, topic: 'Spanish', language: 'es', joinPolicy: 'FOLLOWING', state: 'LIVE', autoAccept: false, voice: true, host: face(2, 'Maria'),
    members, myRole: mine?.role ?? null, seatCount: members.filter((m) => m.role !== 'WATCHER').length, watcherCount: 0, createdAt: T(0),
    seated: members.filter((m) => m.role !== 'WATCHER').map((m) => ({ userId: m.user.userId, joinedAt: m.joinedAt })), iceServers: [], ...over,
  };
}

interface Peer {
  h: PeerHandlers;
  calls: string[];
  closed: boolean;
}

const made: RoomVoice[] = [];

function setup(opts: { micError?: boolean } = {}) {
  const peers: Peer[] = [];
  const sent: { to: number; kind: string; data: unknown }[] = [];
  const mic = { setMuted: jest.fn(), stop: jest.fn(), onLevel: jest.fn(() => () => {}) };
  const rtc: Rtc = {
    supportsSpeaker: false,
    getMic: jest.fn(async () => {
      if (opts.micError) throw new MicError('denied');
      return mic;
    }),
    createPeer: (_ice, _mic, h) => {
      const p: Peer = { h, calls: [], closed: false };
      peers.push(p);
      return {
        createOffer: async () => (p.calls.push('createOffer'), { type: 'offer' as const, sdp: 'o' }),
        handleOffer: async () => (p.calls.push('handleOffer'), { type: 'answer' as const, sdp: 'a' }),
        handleAnswer: async () => void p.calls.push('handleAnswer'),
        addIce: async (c) => void p.calls.push(`ice:${JSON.stringify(c)}`),
        close: () => {
          p.closed = true;
        },
      };
    },
    setSpeaker: () => {},
  };
  const post = jest.fn(async (..._a: unknown[]) => undefined);
  const api = { post } as unknown as ApiClient;
  const voice = new RoomVoice({
    api,
    rtc,
    send: (_d, b) => {
      sent.push(b as { to: number; kind: string; data: unknown });
      return true;
    },
  });
  voice.open(7);
  made.push(voice);
  return { voice, peers, sent, mic, rtc, post };
}

const flush = () => new Promise<void>((r) => setTimeout(r, 0));
const state = (p: Peer, s: LinkState) => p.h.onState(s);

afterEach(() => {
  made.splice(0).forEach((v) => v.end());
  jest.useRealTimers();
});

test('a waiting person opens no link and asks for no microphone', async () => {
  const { voice, peers, rtc } = setup();
  voice.sync(detail([member(2, 'Maria', 'HOST', 1), member(ME, 'Karthick', 'WATCHER', 5)]), ME);
  await flush();
  expect(peers).toHaveLength(0);
  expect(rtc.getMic).not.toHaveBeenCalled();
});

test('getting a seat asks for the mic and opens one link per other seated person; I offer to the earlier ones', async () => {
  const { voice, peers, sent, rtc } = setup();
  voice.sync(detail([member(2, 'Maria', 'HOST', 1), member(3, 'Kenji', 'MEMBER', 2), member(ME, 'Karthick', 'WATCHER', 5), member(4, 'Eva', 'WATCHER', 6)]), ME);
  await flush();
  expect(peers).toHaveLength(0);
  voice.sync(detail([member(2, 'Maria', 'HOST', 1), member(3, 'Kenji', 'MEMBER', 2), member(ME, 'Karthick', 'MEMBER', 9), member(4, 'Eva', 'WATCHER', 6)]), ME);
  await flush();
  await flush();
  expect(rtc.getMic).toHaveBeenCalledTimes(1);
  expect(peers).toHaveLength(2);
  expect(sent.filter((s) => s.kind === 'offer').map((s) => s.to).sort()).toEqual([2, 3]);
  expect(Object.keys(voice.getState().links).sort()).toEqual(['2', '3']);
});

test('the earlier seated person waits for the offer, answers it, and holds ICE until the offer is set', async () => {
  const { voice, peers, sent } = setup();
  voice.sync(detail([member(2, 'Maria', 'HOST', 1), member(ME, 'Karthick', 'MEMBER', 3), member(3, 'Kenji', 'MEMBER', 8)]), ME);
  await flush();
  await flush();
  expect(peers).toHaveLength(2);
  expect(sent.filter((s) => s.kind === 'offer').map((s) => s.to)).toEqual([2]);
  publishRoomEvent({ type: 'room.signal', roomId: 7, data: { from: 3, kind: 'ice', data: { c: 1 } } });
  publishRoomEvent({ type: 'room.signal', roomId: 7, data: { from: 3, kind: 'offer', data: { type: 'offer', sdp: 'x' } } });
  await flush();
  await flush();
  expect(peers[1].calls).toEqual(['handleOffer', 'ice:{"c":1}']);
  expect(sent.find((s) => s.to === 3 && s.kind === 'answer')).toBeTruthy();
});

test('a signal that arrives before my link exists is kept and used once the link opens', async () => {
  const { voice, peers, sent } = setup();
  publishRoomEvent({ type: 'room.signal', roomId: 7, data: { from: 3, kind: 'offer', data: { type: 'offer', sdp: 'x' } } });
  voice.sync(detail([member(2, 'Maria', 'HOST', 1), member(ME, 'Karthick', 'MEMBER', 3), member(3, 'Kenji', 'MEMBER', 8)]), ME);
  await flush();
  await flush();
  expect(peers[1].calls).toContain('handleOffer');
  expect(sent.some((s) => s.to === 3 && s.kind === 'answer')).toBe(true);
});

test('one failed link shows for that person only; Try again offers again', async () => {
  const { voice, peers, sent } = setup();
  voice.sync(detail([member(2, 'Maria', 'HOST', 1), member(3, 'Kenji', 'MEMBER', 2), member(ME, 'Karthick', 'MEMBER', 9)]), ME);
  await flush();
  await flush();
  state(peers[0], 'connected');
  state(peers[1], 'failed');
  expect(voice.getState().links).toEqual({ 2: 'connected', 3: 'failed' });
  sent.length = 0;
  voice.retry(3);
  await flush();
  expect(peers).toHaveLength(3);
  expect(peers[1].closed).toBe(true);
  expect(sent).toEqual([{ roomId: 7, to: 3, kind: 'offer', data: { type: 'offer', sdp: 'o' } }]);
  expect(voice.getState().links[3]).toBe('connecting');
});

test('an offer on a link that already connected rebuilds it as answer only, so offers never cross', async () => {
  const { voice, peers, sent } = setup();
  voice.sync(detail([member(2, 'Maria', 'HOST', 1), member(ME, 'Karthick', 'MEMBER', 9)]), ME);
  await flush();
  await flush();
  publishRoomEvent({ type: 'room.signal', roomId: 7, data: { from: 2, kind: 'answer', data: { type: 'answer', sdp: 'a' } } });
  await flush();
  state(peers[0], 'connected');
  sent.length = 0;
  publishRoomEvent({ type: 'room.signal', roomId: 7, data: { from: 2, kind: 'offer', data: { type: 'offer', sdp: 'again' } } });
  await flush();
  await flush();
  expect(peers[0].closed).toBe(true);
  expect(peers[1].calls).toEqual(['handleOffer']);
  expect(sent.map((x) => x.kind)).toEqual(['answer']);
});

test('a link that never connects fails after the timeout', async () => {
  jest.useFakeTimers();
  const { voice } = setup();
  voice.sync(detail([member(2, 'Maria', 'HOST', 1), member(ME, 'Karthick', 'MEMBER', 9)]), ME);
  await jest.advanceTimersByTimeAsync(10);
  expect(voice.getState().links[2]).toBe('connecting');
  await jest.advanceTimersByTimeAsync(CONNECT_TIMEOUT_MS + 10);
  expect(voice.getState().links[2]).toBe('failed');
});

test('links close when the other person leaves, and all links and the mic close when I lose my seat', async () => {
  const { voice, peers, mic } = setup();
  voice.sync(detail([member(2, 'Maria', 'HOST', 1), member(3, 'Kenji', 'MEMBER', 2), member(ME, 'Karthick', 'MEMBER', 9)]), ME);
  await flush();
  await flush();
  publishRoomEvent({ type: 'room.member_left', roomId: 7, data: { userId: 3 } });
  expect(peers[1].closed).toBe(true);
  expect(peers[0].closed).toBe(false);
  expect(Object.keys(voice.getState().links)).toEqual(['2']);
  voice.sync(detail([member(2, 'Maria', 'HOST', 1), member(ME, 'Karthick', 'WATCHER', 9)]), ME);
  expect(peers[0].closed).toBe(true);
  expect(mic.stop).toHaveBeenCalled();
});

test('muting turns the track off and calls the API; a locked mic cannot be unmuted', async () => {
  const { voice, mic, post } = setup();
  voice.sync(detail([member(2, 'Maria', 'HOST', 1), member(ME, 'Karthick', 'MEMBER', 9)]), ME);
  await flush();
  await flush();
  await voice.toggleMute();
  expect(mic.setMuted).toHaveBeenLastCalledWith(true);
  expect(post).toHaveBeenCalledWith('/api/rooms/7/me/mute');
  expect(voice.getState().muted).toBe(true);
  await voice.toggleMute();
  expect(mic.setMuted).toHaveBeenLastCalledWith(false);
  expect(post).toHaveBeenLastCalledWith('/api/rooms/7/me/unmute');
  publishRoomEvent({ type: 'room.mic', roomId: 7, data: { userId: ME, muted: true, locked: true, byUserId: 2 } });
  expect(voice.getState()).toMatchObject({ muted: true, locked: true, mutedBy: { id: 2, name: 'Maria' } });
  post.mockClear();
  await voice.toggleMute();
  expect(post).not.toHaveBeenCalled();
  expect(mic.setMuted).toHaveBeenLastCalledWith(true);
});

test('remote mic state comes from room.mic and updates that member only', async () => {
  const { voice } = setup();
  voice.sync(detail([member(2, 'Maria', 'HOST', 1), member(3, 'Kenji', 'MEMBER', 2), member(ME, 'Karthick', 'MEMBER', 9)]), ME);
  await flush();
  publishRoomEvent({ type: 'room.mic', roomId: 7, data: { userId: 3, muted: true, locked: false, byUserId: 3 } });
  const m = voice.getState().room!.members;
  expect(m.find((x) => x.user.userId === 3)?.muted).toBe(true);
  expect(m.find((x) => x.user.userId === 2)?.muted).toBeFalsy();
  expect(voice.getState().muted).toBe(false);
});

test('a refused microphone keeps me muted and says so', async () => {
  const { voice, peers, post } = setup({ micError: true });
  voice.sync(detail([member(2, 'Maria', 'HOST', 1), member(ME, 'Karthick', 'MEMBER', 9)]), ME);
  await flush();
  await flush();
  expect(voice.getState()).toMatchObject({ micDenied: true, muted: true, askingMic: false });
  expect(post).toHaveBeenCalledWith('/api/rooms/7/me/mute');
  expect(peers).toHaveLength(0);
});

test('the talking ring follows the audio level and drops after a short hold', async () => {
  jest.useFakeTimers();
  const { voice, peers } = setup();
  voice.sync(detail([member(2, 'Maria', 'HOST', 1), member(ME, 'Karthick', 'MEMBER', 9)]), ME);
  await jest.advanceTimersByTimeAsync(10);
  peers[0].h.onLevel?.(0.3);
  expect(voice.getState().talking).toEqual([2]);
  expect(voice.talkingNames).toEqual(['Maria']);
  peers[0].h.onLevel?.(0);
  expect(voice.getState().talking).toEqual([2]);
  await jest.advanceTimersByTimeAsync(900);
  expect(voice.getState().talking).toEqual([]);
});

test('a chat-only room opens no links and no mic', async () => {
  const { voice, peers, rtc } = setup();
  voice.sync(detail([member(2, 'Maria', 'HOST', 1), member(ME, 'Karthick', 'MEMBER', 9)], { voice: false }), ME);
  await flush();
  expect(peers).toHaveLength(0);
  expect(rtc.getMic).not.toHaveBeenCalled();
});
