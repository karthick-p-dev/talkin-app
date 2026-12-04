import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';
import App from '../../../App';
import { ThemeProvider } from '../../theme';
import { CallController } from './callController';
import { barVisible, CallOverlay } from './CallOverlay';
import { CallsProvider } from './CallsProvider';
import { CallLogRow } from './CallLogRow';
import { callLog } from './callText';
import { MicError, PeerHandlers, Rtc } from './rtc';

async function setup(micOk = true) {
  const posts: string[] = [];
  let h: PeerHandlers | null = null;
  const rtc: Rtc = {
    supportsSpeaker: false,
    getMic: async () => {
      if (!micOk) throw new MicError('denied');
      return { setMuted: () => {}, stop: () => {} };
    },
    createPeer: (_i, _m, handlers) => {
      h = handlers;
      return { createOffer: async () => ({ type: 'offer' as const, sdp: 'o' }), handleOffer: async () => ({ type: 'answer' as const, sdp: 'a' }), handleAnswer: async () => {}, addIce: async () => {}, close: () => {} };
    },
    setSpeaker: () => {},
  };
  const api = {
    post: async (p: string) => (posts.push(p), p === '/api/calls' ? { callId: 5, conversationId: 9, iceServers: [] } : { answeredAt: new Date().toISOString() }),
    get: async () => ({ iceServers: [] }),
  } as unknown as ApiClient;
  const c = new CallController({ api, rtc, send: () => true, tone: () => () => {}, endTone: () => {} });
  const view = await render(
    <ThemeProvider scheme="light">
      <CallsProvider controller={c}>
        <CallOverlay speakerOk={false} />
      </CallsProvider>
    </ThemeProvider>,
  );
  return { c, posts, view, link: () => h! };
}

const incoming = (c: CallController) =>
  act(() => c.handleEvent({ type: 'call.incoming', data: { callId: 5, conversationId: 9, caller: { id: 2, displayName: 'Maria Garcia', avatar: { initials: 'MG', color: '#ba68c8' } } } }));

test('incoming screen shows the caller with Decline and Accept (screen 3)', async () => {
  const { c, posts } = await setup();
  await incoming(c);
  expect(await screen.findByText('Maria Garcia')).toBeTruthy();
  expect(screen.getByText('Talkin voice call')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('call-decline'));
  expect(posts).toEqual(['/api/calls/5/decline']);
  expect(screen.queryByTestId('call-overlay')).toBeNull();
});

test('calling screen (2) then in-call screen (4) with timer, mute, no speaker on the web build, and end', async () => {
  const { c, posts, link } = await setup();
  await act(() => c.start(2, 'Maria Garcia'));
  expect(screen.getByText('Calling…')).toBeTruthy();
  expect(screen.getByTestId('call-mute')).toBeTruthy();
  expect(screen.queryByTestId('call-speaker')).toBeNull();
  await act(async () => {
    c.handleEvent({ type: 'call.state', data: { callId: 5, state: 'ACTIVE', answeredAt: new Date(Date.now() - 65000).toISOString() } });
  });
  await act(async () => link().onState('connected'));
  expect(await screen.findByText('Good connection')).toBeTruthy();
  expect(screen.getByText(/^01:0\d$/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('call-mute'));
  expect(screen.getByText('Muted')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('call-end'));
  expect(posts).toContain('/api/calls/5/end');
  expect(screen.queryByTestId('call-overlay')).toBeNull();
});

test('minimise shows the green bar, tapping it returns (screen 5)', async () => {
  const { c } = await setup();
  await act(() => c.start(2, 'Maria Garcia'));
  await fireEvent.press(screen.getByTestId('call-minimise'));
  expect(barVisible(c.getState())).toBe(true);
  expect(screen.getByText('Maria Garcia · tap to return')).toBeTruthy();
  expect(screen.queryByTestId('call-screen')).toBeNull();
  await fireEvent.press(screen.getByTestId('call-bar'));
  expect(screen.getByTestId('call-screen')).toBeTruthy();
});

test('Weak connection appears when the link stays disconnected', async () => {
  jest.useFakeTimers();
  const { c, link } = await setup();
  await act(() => c.start(2, 'Maria Garcia'));
  await act(async () => {
    c.handleEvent({ type: 'call.state', data: { callId: 5, state: 'ACTIVE', answeredAt: new Date().toISOString() } });
  });
  await act(async () => link().onState('connected'));
  await act(async () => link().onState('disconnected'));
  await act(async () => {
    jest.advanceTimersByTime(3200);
  });
  expect(screen.getByText('Weak connection')).toBeTruthy();
  jest.useRealTimers();
});

test("Couldn't connect sheet with Try again (screen 7)", async () => {
  const { c, link } = await setup();
  await act(() => c.start(2, 'Maria Garcia'));
  await act(async () => {
    c.handleEvent({ type: 'call.state', data: { callId: 5, state: 'ACTIVE' } });
  });
  await act(async () => link().onState('failed'));
  expect(screen.getByText("Couldn't connect")).toBeTruthy();
  expect(screen.getByText('Try again')).toBeTruthy();
});

test('no microphone sheet with Open Settings (screen 8)', async () => {
  const { c, posts } = await setup(false);
  await act(() => c.start(2, 'Maria Garcia'));
  expect(screen.getByText('Turn on the microphone')).toBeTruthy();
  expect(screen.getByText('Open Settings')).toBeTruthy();
  expect(posts).toEqual([]);
});

test('call log wording (screen 6)', () => {
  expect(callLog({ endReason: 'completed', durationMs: 261000, outgoing: true })).toMatchObject({ label: 'Voice call', duration: '4:21', missed: false });
  expect(callLog({ endReason: 'completed', durationMs: 7000, outgoing: false }).duration).toBe('0:07');
  expect(callLog({ endReason: 'no_answer', durationMs: 0, outgoing: false })).toMatchObject({ label: 'Missed voice call', missed: true });
  expect(callLog({ endReason: 'no_answer', durationMs: 0, outgoing: true })).toMatchObject({ label: 'No answer', missed: false });
  expect(callLog({ endReason: 'declined', durationMs: 0, outgoing: true }).label).toBe('Declined');
});

test('call log row shows the label, arrow and taps to call back', async () => {
  const press = jest.fn();
  await render(
    <ThemeProvider scheme="dark">
      <CallLogRow call={{ endReason: 'missed', durationMs: 0, outgoing: false }} time="11:02" onPress={press} />
    </ThemeProvider>,
  );
  expect(screen.getByText('Missed voice call')).toBeTruthy();
  expect(screen.getByTestId('icon-arrow-down-outline')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('call-log'));
  expect(press).toHaveBeenCalled();
});

const convs = [{ id: 7, otherUser: { id: 2, username: 'maria', displayName: 'Maria Garcia' }, lastMessage: null, updatedAt: '2020-01-01T10:00:00Z' }];
const logs = [
  { id: 1, body: null, senderId: 1, sentAt: '2020-01-01T10:00:00Z', call: { endReason: 'completed', durationMs: 261000, outgoing: true } },
  { id: 2, body: null, senderId: 2, sentAt: '2020-01-01T10:05:00Z', call: { endReason: 'no_answer', durationMs: 0, outgoing: false } },
];

async function openChat(canCall: boolean, following = true) {
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
  const fetchFn = jest.fn(async (url: string) => {
    if (url.endsWith('/api/users/me')) return json({ id: 1, username: 'me', nativeLang: 'en', autoTranslate: false });
    if (url.endsWith('/api/conversations?paged=true')) return json(convs);
    if (url.includes('/conversations/7/messages')) return json(logs);
    if (url.endsWith('/api/users/2')) return json({ id: 2, username: 'maria', displayName: 'Maria Garcia', nativeLang: 'es', canCall, isFollowing: following });
    if (url.endsWith('/read') || url.endsWith('/delivered')) return new Response(null, { status: 204 });
    return json({}, 404);
  }) as unknown as jest.Mock;
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  await fireEvent.press(await screen.findByLabelText('Chats'));
  await fireEvent.press(await screen.findByText('Maria Garcia'));
}

test('chat shows call log lines, red for a missed call', async () => {
  await openChat(true);
  expect(await screen.findByText('Voice call 4:21')).toBeTruthy();
  expect(screen.getByText('Missed voice call')).toBeTruthy();
});

test('when not mutual the call icon is grey and a tap shows the tip (screen 1)', async () => {
  await openChat(false, true);
  await screen.findByText('Voice call 4:21');
  const btn = screen.getByLabelText('Call');
  await fireEvent.press(btn);
  expect(await screen.findByText('Follow each other to call')).toBeTruthy();
  expect(screen.getByText('You follow Maria. Calls open when Maria follows you back.')).toBeTruthy();
});

test('when mutual a tap starts the call and, with no microphone in the test runner, shows the sheet', async () => {
  await openChat(true);
  await screen.findByText('Voice call 4:21');
  await fireEvent.press(screen.getByLabelText('Call'));
  expect(await screen.findByText('Turn on the microphone')).toBeTruthy();
  expect(screen.queryByTestId('call-tip')).toBeNull();
});
