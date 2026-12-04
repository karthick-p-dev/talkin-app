import { ApiClient } from '../api/client';
import { MemoryTokenStore } from '../api/tokenStore';
import { backoffMs, ChatSocket, normalizeEvent } from './socket';
import { encodeFrame, parseFrames } from './stomp';

test('stomp frames round trip, heart-beat newlines are ignored', () => {
  const raw = encodeFrame('SEND', { destination: '/x' }, '{"a":1}');
  expect(raw).toBe('SEND\ndestination:/x\n\n{"a":1}\0');
  const frames = parseFrames('\n\n' + 'MESSAGE\nsubscription:sub-0\ncontent-type:application/json\n\n{"type":"typing"}\0\nCONNECTED\nversion:1.2\n\n\0');
  expect(frames.map((f) => f.command)).toEqual(['MESSAGE', 'CONNECTED']);
  expect(frames[0].headers.subscription).toBe('sub-0');
  expect(JSON.parse(frames[0].body)).toEqual({ type: 'typing' });
});

test('back-off doubles from 1 s and stops at 30 s', () => {
  expect([0, 1, 2, 3, 4, 5, 6, 10].map(backoffMs)).toEqual([1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000]);
});

class FakeWs {
  static all: FakeWs[] = [];
  readyState = 0;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((m: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public url: string) {
    FakeWs.all.push(this);
  }
  send(s: string) {
    this.sent.push(s);
  }
  close() {
    this.readyState = 3;
    this.onclose?.();
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  serve(s: string) {
    this.onmessage?.({ data: s });
  }
}

async function setup() {
  jest.useFakeTimers();
  FakeWs.all = [];
  (global as any).WebSocket = FakeWs;
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'tok', refreshToken: 'r' });
  const api = new ApiClient(store, 'http://x', jest.fn() as any);
  const h = { onEvent: jest.fn(), onConnected: jest.fn(), onDisconnected: jest.fn() };
  const socket = new ChatSocket(api, h, (u) => new FakeWs(u) as any);
  return { socket, h };
}
const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

afterEach(() => {
  jest.useRealTimers();
});

test('connects with the token, subscribes to the user queue and forwards events', async () => {
  const { socket, h } = await setup();
  socket.start();
  await flush();
  const ws = FakeWs.all[0];
  expect(ws.url).toBe('ws://x/ws');
  ws.open();
  expect(ws.sent[0]).toContain('CONNECT');
  expect(ws.sent[0]).toContain('Authorization:Bearer tok');
  ws.serve('CONNECTED\nversion:1.2\n\n\0');
  expect(ws.sent[1]).toContain('destination:/user/queue/events');
  expect(h.onConnected).toHaveBeenCalledTimes(1);
  expect(socket.connected).toBe(true);
  ws.serve('MESSAGE\ndestination:/user/queue/events\n\n{"type":"message.new","conversationId":7,"payload":{"messageId":3}}\0');
  expect(h.onEvent).toHaveBeenCalledWith({ type: 'message.new', conversationId: 7, actorId: null, data: { messageId: 3 } });
  socket.stop();
});

test('after a drop it waits 1 s, reconnects, and asks the caller to catch up', async () => {
  const { socket, h } = await setup();
  socket.start();
  await flush();
  const first = FakeWs.all[0];
  first.open();
  first.serve('CONNECTED\nversion:1.2\n\n\0');
  first.close();
  expect(h.onDisconnected).toHaveBeenCalledTimes(1);
  expect(socket.connected).toBe(false);
  expect(FakeWs.all).toHaveLength(1);
  await jest.advanceTimersByTimeAsync(999);
  expect(FakeWs.all).toHaveLength(1);
  await jest.advanceTimersByTimeAsync(2);
  expect(FakeWs.all).toHaveLength(2);
  const second = FakeWs.all[1];
  second.open();
  second.serve('CONNECTED\nversion:1.2\n\n\0');
  expect(h.onConnected).toHaveBeenCalledTimes(2);
  socket.stop();
});

test('a socket that never opens backs off 1 s then 2 s', async () => {
  const { socket } = await setup();
  socket.start();
  await flush();
  FakeWs.all[0].close();
  await jest.advanceTimersByTimeAsync(1000);
  expect(FakeWs.all).toHaveLength(2);
  FakeWs.all[1].close();
  await jest.advanceTimersByTimeAsync(1999);
  expect(FakeWs.all).toHaveLength(2);
  await jest.advanceTimersByTimeAsync(2);
  expect(FakeWs.all).toHaveLength(3);
  socket.stop();
});

describe('normalizeEvent (server shape)', () => {
  test('reads payload as data and userId as actor, as task 50 sends it', () => {
    const e = normalizeEvent({ payload: { typing: true, userId: 2 }, conversationId: 4, type: 'typing' });
    expect(e).toEqual({ type: 'typing', conversationId: 4, actorId: 2, data: { typing: true, userId: 2 } });
  });
  test('presence without a conversation', () => {
    const e = normalizeEvent({ type: 'presence', payload: { userId: 7, online: true } });
    expect(e.conversationId).toBeNull();
    expect(e.data?.online).toBe(true);
    expect(e.actorId).toBe(7);
  });
  test('keeps an already-normal event as it is', () => {
    expect(normalizeEvent({ type: 'message.new', conversationId: 1, data: { messageId: 9 } }).data).toEqual({ messageId: 9 });
  });
});

test('also subscribes to the rooms queue and keeps the room id of a room event', async () => {
  const { socket, h } = await setup();
  socket.start();
  await flush();
  const ws = FakeWs.all[0];
  ws.open();
  ws.serve('CONNECTED\nversion:1.2\n\n\0');
  expect(ws.sent[2]).toContain('destination:/user/queue/rooms');
  ws.serve('MESSAGE\ndestination:/user/queue/rooms\n\n{"type":"room.ended","roomId":7,"payload":{}}\0');
  expect(h.onEvent).toHaveBeenCalledWith(expect.objectContaining({ type: 'room.ended', roomId: 7 }));
  socket.stop();
});
