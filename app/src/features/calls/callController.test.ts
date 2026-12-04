import { ApiClient, ApiError } from '../../api/client';
import { CallController, CONNECT_TIMEOUT_MS, END_TEXT_MS, WEAK_AFTER_MS } from './callController';
import { MicError, PeerHandlers, Rtc } from './rtc';

function fakes(opts: { mic?: 'ok' | 'denied' } = {}) {
  const sent: any[] = [];
  const posts: string[] = [];
  const peer = {
    h: null as PeerHandlers | null,
    ice: [] as unknown[],
    calls: [] as string[],
    createOffer: jest.fn(async () => ({ type: 'offer' as const, sdp: 'o' })),
    handleOffer: jest.fn(async () => ({ type: 'answer' as const, sdp: 'a' })),
    handleAnswer: jest.fn(async () => {}),
    addIce: jest.fn(async (c: unknown) => void peer.ice.push(c)),
    close: jest.fn(),
  };
  const mic = { setMuted: jest.fn(), stop: jest.fn() };
  const rtc: Rtc = {
    supportsSpeaker: true,
    getMic: jest.fn(async () => {
      if (opts.mic === 'denied') throw new MicError('denied');
      return mic;
    }),
    createPeer: jest.fn((_ice, _mic, h) => {
      peer.h = h;
      return peer;
    }),
    setSpeaker: jest.fn(),
  };
  let active: any = undefined;
  let startRes: any = { callId: 5, conversationId: 9, iceServers: [{ urls: ['stun:x'] }] };
  let startErr: any = null;
  const api = {
    post: jest.fn(async (path: string, body?: any) => {
      posts.push(path);
      if (path === '/api/calls') {
        if (startErr) throw startErr;
        return startRes;
      }
      if (path.endsWith('/accept')) return { callId: 5, state: 'ACTIVE', answeredAt: '2026-12-04T10:00:00Z' };
      return {};
    }),
    get: jest.fn(async () => active),
  } as unknown as ApiClient;
  const tones: string[] = [];
  const stops: string[] = [];
  const c = new CallController({
    api,
    rtc,
    send: (d, b) => (sent.push({ d, b }), true),
    tone: (t) => {
      tones.push(t);
      return () => stops.push(t);
    },
    endTone: () => tones.push('end'),
  });
  return { c, rtc, peer, mic, sent, posts, tones, stops, setActive: (v: any) => (active = v), setStartErr: (e: any) => (startErr = e), api };
}

const flush = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};

const incoming = (c: CallController) =>
  c.handleEvent({ type: 'call.incoming', conversationId: 9, data: { callId: 5, conversationId: 9, caller: { id: 2, displayName: 'Maria Garcia', avatar: { initials: 'MG', color: '#ba68c8' } } } });

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('caller', () => {
  it('rings, offers after the answer state, and goes active when the link connects', async () => {
    const f = fakes();
    await f.c.start(2, 'Maria Garcia');
    expect(f.c.getState().phase).toBe('calling');
    expect(f.c.getState().callId).toBe(5);
    expect(f.tones).toContain('ringback');
    expect(f.posts).toEqual(['/api/calls']);

    f.c.handleEvent({ type: 'call.state', data: { callId: 5, state: 'ACTIVE', answeredAt: '2026-12-04T10:00:00Z' } });
    await flush();
    expect(f.stops).toContain('ringback');
    expect(f.c.getState().phase).toBe('connecting');
    expect(f.sent[0]).toEqual({ d: '/app/call.signal', b: { callId: 5, kind: 'offer', data: { type: 'offer', sdp: 'o' } } });

    f.c.handleEvent({ type: 'call.signal', data: { callId: 5, kind: 'ice', data: { candidate: 'early' } } });
    f.c.handleEvent({ type: 'call.signal', data: { callId: 5, kind: 'answer', data: { type: 'answer', sdp: 'a' } } });
    await flush();
    expect(f.peer.handleAnswer).toHaveBeenCalled();
    expect(f.peer.ice).toEqual([{ candidate: 'early' }]);

    f.peer.h!.onIce({ candidate: 'mine' });
    expect(f.sent[1].b).toEqual({ callId: 5, kind: 'ice', data: { candidate: 'mine' } });

    f.peer.h!.onState('connected');
    expect(f.c.getState().phase).toBe('active');
    expect(f.c.getState().answeredAt).toBe('2026-12-04T10:00:00Z');
  });

  it('shows Declined, No answer and Busy for two seconds, then closes', async () => {
    for (const [reason, text] of [['declined', 'Declined'], ['no_answer', 'No answer'], ['busy', 'Busy']]) {
      const f = fakes();
      await f.c.start(2, 'Maria Garcia');
      f.c.handleEvent({ type: 'call.state', data: { callId: 5, state: 'ENDED', endReason: reason } });
      expect(f.c.getState().phase).toBe('ended');
      expect(f.c.getState().endText).toBe(text);
      jest.advanceTimersByTime(END_TEXT_MS + 10);
      expect(f.c.getState().phase).toBe('idle');
    }
  });

  it('shows Busy when the server says the other person is in a call', async () => {
    const f = fakes();
    f.setStartErr(new ApiError(409, { code: 'CALLEE_BUSY' }));
    await f.c.start(2, 'Maria Garcia');
    expect(f.c.getState().endText).toBe('Busy');
  });

  it('does not call when the microphone is refused, and shows the no-mic sheet', async () => {
    const f = fakes({ mic: 'denied' });
    await f.c.start(2, 'Maria Garcia');
    expect(f.c.getState().phase).toBe('nomic');
    expect(f.posts).toEqual([]);
    f.c.dismiss();
    expect(f.c.getState().phase).toBe('idle');
  });

  it('cancels when the caller hangs up while ringing', async () => {
    const f = fakes();
    await f.c.start(2, 'Maria Garcia');
    f.c.hangup();
    expect(f.posts).toContain('/api/calls/5/cancel');
    expect(f.c.getState().phase).toBe('idle');
    expect(f.mic.stop).toHaveBeenCalled();
  });

  it('allows only one call at a time', async () => {
    const f = fakes();
    await f.c.start(2, 'Maria Garcia');
    await f.c.start(3, 'Kenji');
    expect(f.posts.filter((p) => p === '/api/calls')).toHaveLength(1);
    incoming(f.c);
    expect(f.c.getState().incoming).toBe(false);
  });

  it('fails with Try again when no link in 15 seconds, and reports it', async () => {
    const f = fakes();
    await f.c.start(2, 'Maria Garcia');
    f.c.handleEvent({ type: 'call.state', data: { callId: 5, state: 'ACTIVE', answeredAt: 'x' } });
    await flush();
    jest.advanceTimersByTime(CONNECT_TIMEOUT_MS + 10);
    await flush();
    expect(f.c.getState().phase).toBe('failed');
    expect(f.posts).toContain('/api/calls/5/failed');
    await f.c.retry();
    await flush();
    expect(f.posts.filter((p) => p === '/api/calls')).toHaveLength(2);
  });

  it('fails at once when ICE fails', async () => {
    const f = fakes();
    await f.c.start(2, 'Maria Garcia');
    f.c.handleEvent({ type: 'call.state', data: { callId: 5, state: 'ACTIVE' } });
    await flush();
    f.peer.h!.onState('failed');
    expect(f.c.getState().phase).toBe('failed');
  });

  it('shows Weak connection after 3 seconds disconnected, and clears it on reconnect', async () => {
    const f = fakes();
    await f.c.start(2, 'Maria Garcia');
    f.c.handleEvent({ type: 'call.state', data: { callId: 5, state: 'ACTIVE' } });
    await flush();
    f.peer.h!.onState('connected');
    f.peer.h!.onState('disconnected');
    jest.advanceTimersByTime(WEAK_AFTER_MS - 100);
    expect(f.c.getState().weak).toBe(false);
    jest.advanceTimersByTime(200);
    expect(f.c.getState().weak).toBe(true);
    f.peer.h!.onState('connected');
    expect(f.c.getState().weak).toBe(false);
  });

  it('mutes the microphone track and toggles speaker', async () => {
    const f = fakes();
    await f.c.start(2, 'Maria Garcia');
    f.c.mute();
    expect(f.mic.setMuted).toHaveBeenLastCalledWith(true);
    expect(f.c.getState().muted).toBe(true);
    f.c.mute();
    expect(f.mic.setMuted).toHaveBeenLastCalledWith(false);
    f.c.speaker();
    expect(f.rtc.setSpeaker).toHaveBeenCalledWith(true);
  });
});

describe('callee', () => {
  it('rings, accepts, answers the offer that arrived early, and ends with a sound', async () => {
    const f = fakes();
    f.setActive({ callId: 5, state: 'ACTIVE', iceServers: [{ urls: ['stun:x'] }] });
    incoming(f.c);
    expect(f.c.getState()).toMatchObject({ phase: 'incoming', name: 'Maria Garcia', incoming: true });
    expect(f.tones).toContain('ringtone');
    f.c.handleEvent({ type: 'call.signal', data: { callId: 5, kind: 'offer', data: { type: 'offer', sdp: 'o' } } });
    f.c.handleEvent({ type: 'call.signal', data: { callId: 5, kind: 'ice', data: { candidate: 'c1' } } });

    await f.c.accept();
    await flush();
    expect(f.stops).toContain('ringtone');
    expect(f.posts).toContain('/api/calls/5/accept');
    expect(f.peer.handleOffer).toHaveBeenCalled();
    expect(f.sent[0].b).toEqual({ callId: 5, kind: 'answer', data: { type: 'answer', sdp: 'a' } });
    expect(f.peer.ice).toEqual([{ candidate: 'c1' }]);

    f.peer.h!.onState('connected');
    expect(f.c.getState().phase).toBe('active');
    f.c.hangup();
    expect(f.posts).toContain('/api/calls/5/end');
    expect(f.tones).toContain('end');
    expect(f.c.getState().phase).toBe('idle');
  });

  it('declines', async () => {
    const f = fakes();
    incoming(f.c);
    f.c.hangup();
    expect(f.posts).toEqual(['/api/calls/5/decline']);
    expect(f.stops).toContain('ringtone');
  });

  it('closes when the caller gives up', async () => {
    const f = fakes();
    incoming(f.c);
    f.c.handleEvent({ type: 'call.state', data: { callId: 5, state: 'ENDED', endReason: 'no_answer' } });
    expect(f.c.getState().phase).toBe('idle');
  });

  it('shows the no-mic sheet when accepting without a microphone, and declines on close', async () => {
    const f = fakes({ mic: 'denied' });
    incoming(f.c);
    await f.c.accept();
    expect(f.c.getState().phase).toBe('nomic');
    f.c.dismiss();
    expect(f.posts).toContain('/api/calls/5/decline');
  });

  it('minimises to the bar and returns', async () => {
    const f = fakes();
    await f.c.start(2, 'Maria Garcia');
    f.c.minimize(true);
    expect(f.c.getState().minimized).toBe(true);
    f.c.minimize(false);
    expect(f.c.getState().minimized).toBe(false);
  });
});

describe('reload', () => {
  it('shows the incoming screen for a ringing call', async () => {
    const f = fakes();
    f.setActive({ callId: 5, conversationId: 9, state: 'RINGING', callerId: 2, calleeId: 1, otherUser: { id: 2, displayName: 'Maria Garcia', avatar: { initials: 'MG', color: '#ba68c8' } } });
    await f.c.reconcile();
    expect(f.c.getState().phase).toBe('incoming');
  });

  it('ends a stale call of mine', async () => {
    const f = fakes();
    f.setActive({ callId: 5, state: 'RINGING', callerId: 1, calleeId: 2, otherUser: { id: 2, displayName: 'M' } });
    await f.c.reconcile();
    expect(f.posts).toEqual(['/api/calls/5/cancel']);
    f.posts.length = 0;
    f.setActive({ callId: 6, state: 'ACTIVE', callerId: 2, calleeId: 1, otherUser: { id: 2, displayName: 'M' } });
    await f.c.reconcile();
    expect(f.posts).toEqual(['/api/calls/6/end']);
    expect(f.c.getState().phase).toBe('idle');
  });

  it('drops a call the server no longer has', async () => {
    const f = fakes();
    await f.c.start(2, 'Maria Garcia');
    f.setActive(undefined);
    await f.c.reconcile();
    expect(f.c.getState().phase).toBe('idle');
  });
});
