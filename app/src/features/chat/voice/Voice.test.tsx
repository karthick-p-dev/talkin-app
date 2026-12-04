import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { audioMock } from '../../../../__mocks__/expo-audio';
import App from '../../../../App';
import { ApiClient } from '../../../api/client';
import { MemoryTokenStore } from '../../../api/tokenStore';
import { uploadAudio } from '../../../api/chats';
import { resetPlayback } from './playback';
import { formatClock, gestureOf, hashBars, levelsToBars, nextRate } from './voiceUtil';

jest.mock('../../../api/chats', () => ({ ...jest.requireActual('../../../api/chats'), uploadAudio: jest.fn() }));

const upload = uploadAudio as jest.Mock;

const convs = [{ id: 7, otherUser: { id: 2, username: 'ana', displayName: 'Ana Lima' }, lastMessage: null, updatedAt: '2020-01-01T10:00:00Z' }];
const sleep = (ms: number) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));

const touch = (x: number, y: number, t: number, sx = 0, sy = 0) => ({
  nativeEvent: { touches: [], changedTouches: [] },
  touchHistory: {
      indexOfSingleActiveTouch: 0,
      mostRecentTimeStamp: t,
      numberActiveTouches: 1,
      touchBank: [{ touchActive: true, startPageX: sx, startPageY: sy, startTimeStamp: 1, currentPageX: x, currentPageY: y, currentTimeStamp: t, previousPageX: 0, previousPageY: 0, previousTimeStamp: t - 1 }],
  },
});
let clock = 10;
// Calls the responder handlers straight: RNTL skips events once the view says it will not start a new gesture.
type Handlers = Record<string, (x: unknown) => void>;
let handlers: Handlers = {};
const fire = (name: 'Grant' | 'Move' | 'Release', e: ReturnType<typeof touch>) =>
  act(async () => {
    if (name === 'Grant') handlers = screen.getByLabelText('Record voice message').props as Handlers;
    handlers[`onResponder${name}`](e);
  });
async function hold(ms: number, dx = 0, dy = 0) {
  clock += 10;
  await fire('Grant', touch(0, 0, clock));
  await sleep(ms);
  if (dx || dy) {
    clock += 10;
    await fire('Move', touch(dx, dy, clock));
  }
  clock += 10;
  await fire('Release', touch(dx, dy, clock));
  await sleep(20);
}

const voiceMsg = (id: number, sender: number, ms: number, extra: object = {}) => ({
  id,
  body: null,
  senderId: sender,
  sentAt: '2020-01-01T10:0' + id + ':00Z',
  voice: { url: `/api/media/abc${id}`, durationMs: ms },
  ...extra,
});

async function openChat(list: object[] = [], sendVoice: () => Response = () => new Response(JSON.stringify(voiceMsg(50, 1, 3000, { clientId: 'x' })), { status: 201 })) {
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
  const posts: { voiceId?: string; clientId?: string; replyToId?: number }[] = [];
  const fetchFn = jest.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/api/users/me')) return json({ id: 1, username: 'me', nativeLang: 'en' });
    if (url.endsWith('/api/conversations?paged=true')) return json(convs);
    if (url.endsWith('/messages') && init?.method === 'POST') {
      posts.push(JSON.parse(init.body as string));
      return sendVoice();
    }
    if (url.includes('/conversations/7/messages')) return json(list);
    if (url.endsWith('/api/users/2')) return json({ id: 2, username: 'ana', displayName: 'Ana Lima', nativeLang: 'es' });
    return json({}, 404);
  }) as unknown as jest.Mock;
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  await fireEvent.press(await screen.findByLabelText('Chats'));
  await fireEvent.press(await screen.findByText('Ana Lima'));
  await screen.findByLabelText('Message');
  return { fetchFn, posts };
}

beforeEach(() => {
  audioMock.reset();
  upload.mockReset();
  upload.mockResolvedValue({ id: 'up1', url: '/api/media/up1', durationMs: 1100 });
  resetPlayback();
});

describe('helpers', () => {
  test('clock text', () => {
    expect(formatClock(3000)).toBe('0:03');
    expect(formatClock(72000)).toBe('1:12');
    expect(formatClock(120000)).toBe('2:00');
  });
  test('slide left past 80 cancels, up past 60 locks', () => {
    expect(gestureOf(-81, 0)).toBe('cancel');
    expect(gestureOf(-80, 0)).toBe('hold');
    expect(gestureOf(0, -61)).toBe('lock');
    expect(gestureOf(0, -60)).toBe('hold');
    expect(gestureOf(-90, -90)).toBe('cancel');
  });
  test('bars are stable per id and fill 30 bars', () => {
    expect(hashBars('abc')).toEqual(hashBars('abc'));
    expect(hashBars('abc')).not.toEqual(hashBars('abd'));
    expect(hashBars('abc')).toHaveLength(30);
    const bars = levelsToBars([-60, -30, 0]);
    expect(bars).toHaveLength(30);
    expect(Math.min(...bars)).toBeGreaterThanOrEqual(0.15);
    expect(Math.max(...bars)).toBeLessThanOrEqual(1);
    expect(levelsToBars([])).toEqual([]);
  });
  test('speed goes 1x, 1.5x, 2x, then 1x', () => {
    expect(nextRate(1)).toBe(1.5);
    expect(nextRate(1.5)).toBe(2);
    expect(nextRate(2)).toBe(1);
  });
});

describe('composer', () => {
  test('empty box shows the mic; typing turns it into send; clearing brings the mic back', async () => {
    await openChat();
    expect(screen.getByLabelText('Record voice message')).toBeTruthy();
    expect(screen.queryByLabelText('Send')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Message'), 'hi');
    expect(screen.getByLabelText('Send')).toBeTruthy();
    expect(screen.queryByLabelText('Record voice message')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Message'), '');
    expect(screen.getByLabelText('Record voice message')).toBeTruthy();
  });

  test('holding shows the red dot, timer, slide to cancel and the lock; letting go sends at once', async () => {
    const { posts } = await openChat();
    await fire('Grant', touch(0, 0, 20));
    expect(await screen.findByTestId('recording-bar')).toBeTruthy();
    expect(screen.getByTestId('record-dot')).toBeTruthy();
    expect(screen.getByText('slide to cancel')).toBeTruthy();
    expect(screen.getByTestId('lock-handle')).toBeTruthy();
    expect(screen.getByTestId('record-timer').props.children).toBe('0:00');
    await sleep(1150);
    await fire('Release', touch(0, 0, 30));
    await waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
    expect(upload.mock.calls[0][1]).toBe('file:///rec-1.m4a');
    expect(upload.mock.calls[0][2]).toBeGreaterThanOrEqual(1000);
    expect(await screen.findByTestId('voice-bubble')).toBeTruthy();
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({ voiceId: 'up1' });
    expect(posts[0].clientId).toBeTruthy();
    expect(screen.queryByTestId('recording-bar')).toBeNull();
  });

  test('a tap shorter than 1 second shows "Hold to record" and sends nothing', async () => {
    const { posts } = await openChat();
    await hold(100);
    expect(await screen.findByTestId('hold-hint')).toBeTruthy();
    expect(screen.getByText('Hold to record')).toBeTruthy();
    expect(upload).not.toHaveBeenCalled();
    expect(posts).toHaveLength(0);
    expect(screen.queryByTestId('voice-bubble')).toBeNull();
  });

  test('sliding left past 80 px while recording sends nothing', async () => {
    const { posts } = await openChat();
    await fire('Grant', touch(0, 0, 20));
    await screen.findByTestId('recording-bar');
    await sleep(1100);
    await fire('Move', touch(-100, 0, 30));
    expect(await screen.findByText('release to cancel')).toBeTruthy();
    await fire('Release', touch(-100, 0, 40));
    await sleep(50);
    expect(screen.queryByTestId('recording-bar')).toBeNull();
    expect(upload).not.toHaveBeenCalled();
    expect(posts).toHaveLength(0);
  });

  test('slide up locks: trash sends nothing; send arrow sends', async () => {
    const { posts } = await openChat();
    await hold(1100, 0, -70);
    expect(await screen.findByTestId('voice-preview')).toBeTruthy();
    expect(screen.queryByTestId('recording-bar')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Delete recording'));
    await sleep(20);
    expect(screen.queryByTestId('voice-preview')).toBeNull();
    expect(screen.getByLabelText('Record voice message')).toBeTruthy();
    expect(upload).not.toHaveBeenCalled();

    await hold(1100, 0, -70);
    await screen.findByTestId('voice-preview');
    await fireEvent.press(screen.getByLabelText('Send voice message'));
    await waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(screen.queryByTestId('voice-preview')).toBeNull();
  });

  test('locked: stop gives a preview that plays and pauses', async () => {
    await openChat();
    await hold(1100, 0, -70);
    await screen.findByTestId('voice-preview');
    await fireEvent.press(screen.getByLabelText('Stop recording'));
    await fireEvent.press(await screen.findByLabelText('Play preview'));
    expect(audioMock.players[0].playing).toBe(true);
    expect(audioMock.players[0].source).toEqual({ uri: 'file:///rec-1.m4a' });
    await fireEvent.press(await screen.findByLabelText('Pause preview'));
    expect(audioMock.players[0].playing).toBe(false);
  });

  test('the first refusal of the microphone shows how to turn it on', async () => {
    audioMock.permission = { granted: false, canAskAgain: false, status: 'denied' };
    await openChat();
    await hold(50);
    expect(await screen.findByText('Turn on the microphone for Talkin in Settings')).toBeTruthy();
    expect(screen.getByLabelText('Open Settings')).toBeTruthy();
    expect(audioMock.recorder.started).toBe(0);
    await fireEvent.press(screen.getByLabelText('Close'));
    expect(screen.queryByTestId('mic-denied')).toBeNull();
  });

  test('asking the first time only grants; the next hold records', async () => {
    audioMock.permission = { granted: false, canAskAgain: true, status: 'undetermined' };
    await openChat();
    await hold(50);
    expect(audioMock.permission.granted).toBe(true);
    expect(audioMock.recorder.started).toBe(0);
    expect(screen.queryByTestId('mic-denied')).toBeNull();
    await hold(1100);
    await waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
  });
});

describe('sending', () => {
  test('a failed upload shows the failed state and tap retries without a second upload when the first worked', async () => {
    upload.mockRejectedValueOnce(new Error('net'));
    const { posts } = await openChat();
    await hold(1100);
    expect(await screen.findByTestId('tick-failed')).toBeTruthy();
    expect(posts).toHaveLength(0);
    await fireEvent.press(screen.getByTestId('tick-failed'));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(upload).toHaveBeenCalledTimes(2);
  });

  test('a failed message post keeps the upload and retry only posts again', async () => {
    let n = 0;
    const { posts } = await openChat([], () => (n++ === 0 ? new Response('{}', { status: 500 }) : new Response(JSON.stringify(voiceMsg(50, 1, 3000, { clientId: 'x' })), { status: 201 })));
    await hold(1100);
    await screen.findByTestId('tick-failed');
    await fireEvent.press(screen.getByTestId('tick-failed'));
    await waitFor(() => expect(posts).toHaveLength(2));
    expect(upload).toHaveBeenCalledTimes(1);
    expect(posts[1].voiceId).toBe('up1');
  });
});

describe('voice bubble', () => {
  const list = [voiceMsg(1, 2, 3000), voiceMsg(2, 2, 5000)];

  test('shows the duration, about 30 bars and no copy or edit in the menu', async () => {
    await openChat(list);
    const durations = await screen.findAllByTestId('voice-duration');
    expect(durations.map((d) => d.props.children)).toEqual(['0:05', '0:03']);
    expect(screen.getAllByTestId('voice-wave')[0].children).toHaveLength(30);
    await fireEvent(screen.getAllByTestId('bubble-theirs')[0], 'longPress');
    expect(await screen.findByLabelText('Reply')).toBeTruthy();
    expect(screen.getByLabelText('Delete')).toBeTruthy();
    expect(screen.queryByLabelText('Copy')).toBeNull();
    expect(screen.queryByLabelText('Edit')).toBeNull();
  });

  test('play fills the wave, speed cycles, and only one note plays at a time', async () => {
    await openChat(list);
    const plays = await screen.findAllByLabelText('Play voice message');
    expect(screen.queryByLabelText('Playback speed 1x')).toBeNull();
    await fireEvent.press(plays[1]);
    const p = audioMock.players[0];
    expect(p.playing).toBe(true);
    expect(p.source).toEqual({ uri: 'http://x/api/media/abc1' });
    await act(async () => {
      p.currentTime = 1.5;
    });
    await waitFor(() => expect(screen.getAllByTestId('wave-bar-played').length).toBeGreaterThan(10));
    expect(screen.getAllByTestId('voice-duration')[1].props.children).toBe('0:02');
    await fireEvent.press(screen.getByLabelText('Playback speed 1x'));
    expect(p.rate).toBe(1.5);
    await fireEvent.press(screen.getByLabelText('Playback speed 1.5x'));
    expect(p.rate).toBe(2);
    await fireEvent.press(screen.getByLabelText('Playback speed 2x'));
    expect(p.rate).toBe(1);
    await fireEvent.press(screen.getAllByLabelText('Play voice message')[0]);
    expect(p.source).toEqual({ uri: 'http://x/api/media/abc2' });
    expect(screen.getAllByLabelText('Pause voice message')).toHaveLength(1);
    expect(screen.getAllByTestId('voice-duration')[1].props.children).toBe('0:03');
  });

  test('at the end of a note the bubble returns to play, resets the wave and time, and keeps the speed chip', async () => {
    await openChat(list);
    const plays = await screen.findAllByLabelText('Play voice message');
    await fireEvent.press(plays[1]);
    const p = audioMock.players[0];
    await fireEvent.press(screen.getByLabelText('Playback speed 1x'));
    await act(async () => {
      p.currentTime = 1.5;
    });
    await waitFor(() => expect(screen.getAllByTestId('wave-bar-played').length).toBeGreaterThan(10));
    await act(async () => {
      p.currentTime = 3;
    });
    await waitFor(() => expect(screen.getAllByLabelText('Play voice message')).toHaveLength(2));
    expect(screen.queryByTestId('wave-bar-played')).toBeNull();
    expect(screen.getAllByTestId('voice-duration')[1].props.children).toBe('0:03');
    expect(screen.getByLabelText('Playback speed 1.5x')).toBeTruthy();
    expect(p.playing).toBe(false);
    await fireEvent.press(screen.getAllByLabelText('Play voice message')[1]);
    expect(p.playing).toBe(true);
    expect(p.rate).toBe(1.5);
  });

  test('a finish event from the player returns the icon to play, and a stale one does not reset another note', async () => {
    await openChat(list);
    const plays = await screen.findAllByLabelText('Play voice message');
    await fireEvent.press(plays[1]);
    const p = audioMock.players[0];
    await act(async () => p.listeners.playbackStatusUpdate({ didJustFinish: true }));
    expect(screen.getAllByLabelText('Play voice message')).toHaveLength(2);
    await fireEvent.press(screen.getAllByLabelText('Play voice message')[1]);
    await fireEvent.press(screen.getAllByLabelText('Play voice message')[0]);
    expect(screen.getAllByLabelText('Pause voice message')).toHaveLength(1);
    await act(async () => p.listeners.playbackStatusUpdate({ didJustFinish: false }));
    expect(screen.getAllByLabelText('Pause voice message')).toHaveLength(1);
    expect(screen.getAllByLabelText('Play voice message')).toHaveLength(1);
  });

  test('a deleted voice note reads "This message was deleted"', async () => {
    await openChat([{ id: 1, body: null, senderId: 2, sentAt: '2020-01-01T10:01:00Z', deleted: true, voice: null }]);
    expect(await screen.findByText('This message was deleted')).toBeTruthy();
    expect(screen.queryByTestId('voice-bubble')).toBeNull();
  });
});

describe('chat list', () => {
  test('a voice message shows as "Voice message (0:03)"', async () => {
    const store = new MemoryTokenStore();
    await store.set({ accessToken: 'a', refreshToken: 'r' });
    const row = { ...convs[0], lastMessage: { id: 5, body: 'Voice message (0:03)', senderId: 1, sentAt: '2020-01-01T10:00:00Z' } };
    const fetchFn = jest.fn(async (url: string) => {
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
      if (url.endsWith('/api/users/me')) return json({ id: 1, username: 'me', nativeLang: 'en' });
      if (url.endsWith('/api/conversations?paged=true')) return json([row]);
      return json({});
    });
    const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
    await render(<App store={store} api={api} />);
    await fireEvent.press(await screen.findByLabelText('Chats'));
    expect(await screen.findByText('Voice message (0:03)')).toBeTruthy();
  });
});
