import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';
import { MemoryPrefsStore } from '../../prefs';

jest.mock('../../realtime', () => ({ startRealtime: () => () => {} }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));

const convs = [{ id: 7, otherUser: { id: 2, username: 'kenji', displayName: 'Kenji Sato' }, lastMessage: null, updatedAt: '2020-01-01T10:00:00Z' }];
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

interface Opts {
  me?: Record<string, unknown>;
  msgs?: any[];
  translate?: (text: string, lang: string) => Response | Promise<Response>;
  perMessage?: (id: number, lang: string | null) => Response | Promise<Response>;
  prefs?: MemoryPrefsStore;
}

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });

async function openChat(o: Opts = {}) {
  const calls: { method: string; url: string; body?: any }[] = [];
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const me = { id: 1, username: 'me', nativeLang: 'en', autoTranslate: false, ...o.me };
  const msgs = o.msgs ?? [{ id: 1, body: '今日は何をしましたか？', senderId: 2, sentAt: ago(60000) }];
  const fetchFn = jest.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(init.body as string) : undefined;
    calls.push({ method, url, body });
    if (url.endsWith('/api/users/me') && method === 'GET') return json(me);
    if (url.endsWith('/api/users/me') && method === 'PUT') return json({ ...me, ...body });
    if (url.endsWith('/api/conversations?paged=true')) return json(convs);
    if (url.endsWith('/api/users/2')) return json({ id: 2, username: 'kenji', displayName: 'Kenji Sato', nativeLang: 'ja' });
    if (url.endsWith('/api/users/me/translation-usage')) return json({ usedToday: 1240, limit: 10000 });
    if (url.endsWith('/api/translate')) return o.translate ? o.translate(body.text, body.lang) : json({ translated: `[${body.lang}] ${body.text}`, isTranslated: true });
    const t = /\/messages\/(\d+)\/translation(?:\?lang=(\w+))?/.exec(url);
    if (t) return o.perMessage ? o.perMessage(Number(t[1]), t[2] ?? null) : json({ translated: `(${t[2]}) What did you do today?`, isTranslated: true });
    if (/\/conversations\/7\/messages/.test(url) && method === 'POST') return json({ id: 50, body: body.body, senderId: 1, sentAt: ago(0), original: body.originalBody ? { body: body.originalBody, lang: body.originalLang } : null, clientId: body.clientId }, 201);
    if (url.includes('/conversations/7/messages')) return json(msgs);
    return json({}, 404);
  }) as unknown as jest.Mock;
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  const prefsStore = o.prefs ?? new MemoryPrefsStore();
  await render(<App store={store} api={api} prefsStore={prefsStore} />);
  await fireEvent.press(await screen.findByLabelText('Chats'));
  await fireEvent.press(await screen.findByText('Kenji Sato'));
  return { calls, prefsStore };
}

const posted = (calls: { method: string; url: string; body?: any }[], tail: string) => calls.filter((c) => c.method === 'POST' && c.url.endsWith(tail));

describe('incoming: tap to translate', () => {
  test('a translate icon sits next to their text message, none next to mine', async () => {
    await openChat({ msgs: [{ id: 1, body: 'hola', senderId: 2, sentAt: ago(9000) }, { id: 2, body: 'hi', senderId: 1, sentAt: ago(8000) }] });
    await screen.findByLabelText('Message: hola');
    expect(screen.getAllByLabelText('Translate message')).toHaveLength(1);
  });

  test('tap shows original, translation, "Translated by AI", the language chip and a fold arrow; no request before the tap', async () => {
    const { calls } = await openChat();
    await screen.findByLabelText('Message: 今日は何をしましたか？');
    expect(calls.some((c) => c.url.includes('/translation'))).toBe(false);
    await fireEvent.press(screen.getByLabelText('Translate message'));
    expect(await screen.findByText('(en) What did you do today?')).toBeTruthy();
    expect(screen.getByText('Translated by AI')).toBeTruthy();
    expect(screen.getByText('EN')).toBeTruthy();
    expect(screen.getByText('今日は何をしましたか？')).toBeTruthy();
    expect(screen.queryByLabelText('Translate message')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Hide translation'));
    expect(screen.queryByText('(en) What did you do today?')).toBeNull();
    expect(screen.getByLabelText('Translate message')).toBeTruthy();
  });

  test('the language starts as translateTo, else nativeLang', async () => {
    const { calls } = await openChat({ me: { translateTo: 'ta' } });
    await fireEvent.press(await screen.findByLabelText('Translate message'));
    await screen.findByText('(ta) What did you do today?');
    expect(calls.some((c) => c.url.endsWith('/messages/1/translation?lang=ta'))).toBe(true);
  });

  test('the chip opens the language page; one pick changes only that message and does not save a default', async () => {
    const { calls } = await openChat();
    await fireEvent.press(await screen.findByLabelText('Translate message'));
    await screen.findByText('(en) What did you do today?');
    await fireEvent.press(screen.getByLabelText('Change language'));
    expect(await screen.findByTestId('translate-language-page')).toBeTruthy();
    expect(screen.getByText('SUGGESTED')).toBeTruthy();
    expect(screen.getByLabelText('my language: English')).toBeTruthy();
    expect(screen.getByLabelText('their language: Japanese')).toBeTruthy();
    expect(screen.getByText('ALL LANGUAGES')).toBeTruthy();
    expect(screen.getByLabelText('Spanish')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Spanish'));
    expect(await screen.findByText('(es) What did you do today?')).toBeTruthy();
    expect(screen.queryByTestId('translate-language-page')).toBeNull();
    expect(calls.some((c) => c.method === 'PUT' && c.url.endsWith('/api/users/me'))).toBe(false);
  });

  test('search narrows the list', async () => {
    await openChat();
    await fireEvent.press(await screen.findByLabelText('Translate message'));
    await fireEvent.press(await screen.findByLabelText('Change language'));
    await fireEvent.changeText(screen.getByLabelText('Search language'), 'tamil');
    expect(screen.getByLabelText('Tamil')).toBeTruthy();
    expect(screen.queryByLabelText('Spanish')).toBeNull();
  });

  test('"Use for all my chats" saves the pick as my default language', async () => {
    const { calls } = await openChat();
    await fireEvent.press(await screen.findByLabelText('Translate message'));
    await fireEvent.press(await screen.findByLabelText('Change language'));
    await fireEvent(screen.getByLabelText('Use for all my chats'), 'valueChange', true);
    await fireEvent.press(screen.getByLabelText('French'));
    await waitFor(() => expect(calls.filter((c) => c.method === 'PUT').pop()?.body?.translateTo).toBe('fr'));
    expect(await screen.findByText('(fr) What did you do today?')).toBeTruthy();
  });

  test('shimmer while translating, then the text', async () => {
    let release: (r: Response) => void = () => {};
    await openChat({ perMessage: () => new Promise<Response>((r) => (release = r)) });
    await fireEvent.press(await screen.findByLabelText('Translate message'));
    expect(await screen.findByTestId('shimmer')).toBeTruthy();
    expect(screen.getByText('Translating…')).toBeTruthy();
    await act(async () => release(json({ translated: 'done text', isTranslated: true })));
    expect(await screen.findByText('done text')).toBeTruthy();
    expect(screen.queryByTestId('shimmer')).toBeNull();
  });

  test('503 shows "Couldn\'t translate" with Try again, which asks again', async () => {
    let fail = true;
    await openChat({ perMessage: () => (fail ? json({ code: 'TRANSLATE_UNAVAILABLE' }, 503) : json({ translated: 'ok now', isTranslated: true })) });
    await fireEvent.press(await screen.findByLabelText('Translate message'));
    expect(await screen.findByText("Couldn't translate")).toBeTruthy();
    fail = false;
    await fireEvent.press(screen.getByLabelText('Try again'));
    expect(await screen.findByText('ok now')).toBeTruthy();
    expect(screen.queryByText("Couldn't translate")).toBeNull();
  });

  test('429 shows the "Daily limit reached" card', async () => {
    await openChat({ perMessage: () => json({ code: 'TRANSLATE_LIMIT', limit: 10000, used: 10000 }, 429) });
    await fireEvent.press(await screen.findByLabelText('Translate message'));
    expect(await screen.findByText('Daily limit reached')).toBeTruthy();
    expect(screen.getByText(/You used 10,000 translated characters today/)).toBeTruthy();
  });

  test('auto mode keeps the automatic translation line', async () => {
    await openChat({ me: { autoTranslate: true }, perMessage: () => json({ translated: 'auto line', isTranslated: true }) });
    expect(await screen.findByText('auto line')).toBeTruthy();
    expect(screen.getByTestId('bubble-translation')).toBeTruthy();
  });
});

describe('composer: write mode', () => {
  const typeAndWait = async (text: string) => {
    await fireEvent.changeText(screen.getByLabelText('Message'), text);
    await act(async () => {
      jest.advanceTimersByTime(650);
    });
  };
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('translate icon next to the +; tap shows the line with their language chip', async () => {
    await openChat();
    await screen.findByLabelText('Message: 今日は何をしましたか？');
    expect(screen.queryByTestId('write-line')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Translate what I write'));
    expect(await screen.findByTestId('write-line')).toBeTruthy();
    expect(await screen.findByText('JA')).toBeTruthy();
    expect(screen.getByText('Type below, we translate to Japanese')).toBeTruthy();
    expect(screen.getByLabelText('Translate what I write').props.accessibilityState.selected).toBe(true);
    await fireEvent.press(screen.getByLabelText('Translate what I write'));
    expect(screen.queryByTestId('write-line')).toBeNull();
  });

  test('asks after 600 ms of no typing, not before, and only once for one pause', async () => {
    const { calls } = await openChat();
    await screen.findByLabelText('Message: 今日は何をしましたか？');
    await fireEvent.press(screen.getByLabelText('Translate what I write'));
    await fireEvent.changeText(screen.getByLabelText('Message'), 'How are');
    await act(async () => {
      jest.advanceTimersByTime(400);
    });
    expect(posted(calls, '/api/translate')).toHaveLength(0);
    await fireEvent.changeText(screen.getByLabelText('Message'), 'How are you?');
    await act(async () => {
      jest.advanceTimersByTime(400);
    });
    expect(posted(calls, '/api/translate')).toHaveLength(0);
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    await waitFor(() => expect(posted(calls, '/api/translate')).toHaveLength(1));
    expect(posted(calls, '/api/translate')[0].body).toEqual({ text: 'How are you?', lang: 'ja' });
    expect(await screen.findByText('[ja] How are you?')).toBeTruthy();
  });

  test('no request for empty text or one character', async () => {
    const { calls } = await openChat();
    await screen.findByLabelText('Message: 今日は何をしましたか？');
    await fireEvent.press(screen.getByLabelText('Translate what I write'));
    await typeAndWait('H');
    await typeAndWait('   ');
    await typeAndWait('');
    expect(posted(calls, '/api/translate')).toHaveLength(0);
  });

  test('purple send posts the translation as body with originalBody and originalLang; I see "You wrote"', async () => {
    const { calls } = await openChat();
    await screen.findByLabelText('Message: 今日は何をしましたか？');
    await fireEvent.press(screen.getByLabelText('Translate what I write'));
    await typeAndWait('How are you?');
    await screen.findByText('[ja] How are you?');
    await fireEvent.press(screen.getByLabelText('Send translation'));
    await waitFor(() => expect(posted(calls, '/messages').length).toBe(1));
    expect(posted(calls, '/messages')[0].body).toMatchObject({ body: '[ja] How are you?', originalBody: 'How are you?', originalLang: 'en' });
    expect(await screen.findByText('You wrote: How are you?')).toBeTruthy();
    expect(screen.getByLabelText('Message').props.value).toBe('');
  });

  test('the normal send still sends what I typed, without original fields', async () => {
    const { calls } = await openChat();
    await screen.findByLabelText('Message: 今日は何をしましたか？');
    await fireEvent.press(screen.getByLabelText('Translate what I write'));
    await typeAndWait('How are you?');
    await screen.findByText('[ja] How are you?');
    await fireEvent.press(screen.getByLabelText('Send'));
    await waitFor(() => expect(posted(calls, '/messages').length).toBe(1));
    const body = posted(calls, '/messages')[0].body;
    expect(body.body).toBe('How are you?');
    expect(body.originalBody).toBeUndefined();
  });

  test('mic shows while the box is empty, even in write mode', async () => {
    await openChat();
    await screen.findByLabelText('Message: 今日は何をしましたか？');
    await fireEvent.press(screen.getByLabelText('Translate what I write'));
    expect(screen.queryByLabelText('Send')).toBeNull();
    expect(screen.getByLabelText('Message')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Message'), 'hi there');
    expect(screen.getByLabelText('Send')).toBeTruthy();
  });

  test('the chip opens the language page; the pick re-translates in that language', async () => {
    const { calls } = await openChat();
    await screen.findByLabelText('Message: 今日は何をしましたか？');
    await fireEvent.press(screen.getByLabelText('Translate what I write'));
    await typeAndWait('How are you?');
    await screen.findByText('[ja] How are you?');
    await fireEvent.press(screen.getByLabelText('Change writing language'));
    expect(await screen.findByTestId('translate-language-page')).toBeTruthy();
    expect(screen.queryByLabelText('Use for all my chats')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Spanish'));
    await act(async () => {
      jest.advanceTimersByTime(650);
    });
    expect(await screen.findByText('[es] How are you?')).toBeTruthy();
    expect(posted(calls, '/api/translate').pop()?.body.lang).toBe('es');
  });

  test('"Ask each time" opens the language page first and starts with no language', async () => {
    const prefs = new MemoryPrefsStore({ notifyMessages: true, notifyFollowers: true, writeTo: 'ask', showYouWrote: true });
    await openChat({ prefs });
    await screen.findByLabelText('Message: 今日は何をしましたか？');
    await fireEvent.press(screen.getByLabelText('Translate what I write'));
    expect(await screen.findByTestId('translate-language-page')).toBeTruthy();
    await fireEvent.press(screen.getAllByLabelText('Back').at(-1)!);
    expect(screen.getByText('Pick a language to write in')).toBeTruthy();
  });

  test('503 shows the error card and "Translation not available"; the normal send still works', async () => {
    const { calls } = await openChat({ translate: () => json({ code: 'TRANSLATE_UNAVAILABLE' }, 503) });
    await screen.findByLabelText('Message: 今日は何をしましたか？');
    await fireEvent.press(screen.getByLabelText('Translate what I write'));
    await typeAndWait('How are you?');
    expect(await screen.findByText("Couldn't translate")).toBeTruthy();
    expect(screen.getByText('Translation not available')).toBeTruthy();
    expect(screen.queryByLabelText('Send translation')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Send'));
    await waitFor(() => expect(posted(calls, '/messages').length).toBe(1));
  });

  test('Try again asks again', async () => {
    let fail = true;
    const { calls } = await openChat({ translate: (t) => (fail ? json({ code: 'TRANSLATE_UNAVAILABLE' }, 503) : json({ translated: `ok ${t}`, isTranslated: true })) });
    await screen.findByLabelText('Message: 今日は何をしましたか？');
    await fireEvent.press(screen.getByLabelText('Translate what I write'));
    await typeAndWait('How are you?');
    await screen.findByText("Couldn't translate");
    fail = false;
    await fireEvent.press(screen.getByLabelText('Try again'));
    await act(async () => {
      jest.advanceTimersByTime(650);
    });
    expect(await screen.findByText('ok How are you?')).toBeTruthy();
    expect(posted(calls, '/api/translate')).toHaveLength(2);
  });

  test('429 shows the limit card, stops asking, and only my own words can be sent', async () => {
    const { calls } = await openChat({ translate: () => json({ code: 'TRANSLATE_LIMIT', limit: 10000, used: 10000 }, 429) });
    await screen.findByLabelText('Message: 今日は何をしましたか？');
    await fireEvent.press(screen.getByLabelText('Translate what I write'));
    await typeAndWait('How are you?');
    expect(await screen.findByText('Daily limit reached')).toBeTruthy();
    expect(screen.queryByLabelText('Send translation')).toBeNull();
    await typeAndWait('How are you today?');
    expect(posted(calls, '/api/translate')).toHaveLength(1);
    await fireEvent.press(screen.getByLabelText('Send'));
    await waitFor(() => expect(posted(calls, '/messages').length).toBe(1));
    expect(posted(calls, '/messages')[0].body.body).toBe('How are you today?');
  });
});

describe('after sending', () => {
  const mineWithOriginal = [
    { id: 1, body: 'お元気ですか？', senderId: 1, sentAt: ago(9000), original: { body: 'How are you?', lang: 'en' } },
  ];
  test('"You wrote: ..." shows under my translated bubble', async () => {
    await openChat({ msgs: mineWithOriginal });
    expect(await screen.findByText('You wrote: How are you?')).toBeTruthy();
  });
  test('it is hidden when the setting is off', async () => {
    const prefs = new MemoryPrefsStore({ notifyMessages: true, notifyFollowers: true, writeTo: 'their', showYouWrote: false });
    await openChat({ msgs: mineWithOriginal, prefs });
    await screen.findByLabelText('Message: お元気ですか？');
    expect(screen.queryByText(/You wrote/)).toBeNull();
  });
  test('messages without an original show nothing extra', async () => {
    await openChat({ msgs: [{ id: 1, body: 'plain', senderId: 1, sentAt: ago(9000) }] });
    await screen.findByLabelText('Message: plain');
    expect(screen.queryByTestId('you-wrote')).toBeNull();
  });
});

describe('Settings > Translation', () => {
  async function openPage(o: Opts = {}) {
    const calls: { method: string; url: string; body?: any }[] = [];
    const store = new MemoryTokenStore();
    await store.set({ accessToken: 'a', refreshToken: 'r' });
    const me = { id: 1, username: 'me', nativeLang: 'en', displayName: 'Me', country: 'US', learningLangs: [], interests: [], intro: '', autoTranslate: true, ...o.me };
    const fetchFn = jest.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const body = init?.body ? JSON.parse(init.body as string) : undefined;
      calls.push({ method, url, body });
      if (url.endsWith('/api/users/me/translation-usage')) return json({ usedToday: 1240, limit: 10000 });
      if (url.endsWith('/api/users/me') && method === 'PUT') return json({ ...me, ...body });
      if (url.endsWith('/api/users/me')) return json(me);
      if (url.endsWith('/api/users/me/blocked')) return json([]);
      return json([], 200);
    }) as unknown as jest.Mock;
    const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
    const prefsStore = o.prefs ?? new MemoryPrefsStore();
    await render(<App store={store} api={api} prefsStore={prefsStore} />);
    await fireEvent.press(await screen.findByLabelText('Me'));
    await fireEvent.press(await screen.findByLabelText('Settings'));
    await fireEvent.press(await screen.findByLabelText('Translation'));
    return { calls, prefsStore };
  }

  test('shows my language, the two segments, the switch and today\'s usage', async () => {
    await openPage();
    expect(await screen.findByText('English')).toBeTruthy();
    expect(screen.getByLabelText('Incoming messages Auto').props.accessibilityState.checked).toBe(true);
    expect(screen.getByLabelText('Write to people in Their language').props.accessibilityState.checked).toBe(true);
    expect(screen.getByLabelText('Show "You wrote"').props.value).toBe(true);
    expect(await screen.findByText('Translated today 1,240 of 10,000')).toBeTruthy();
  });

  test('Tap saves autoTranslate=false, Auto saves true', async () => {
    const { calls } = await openPage();
    await fireEvent.press(await screen.findByLabelText('Incoming messages Tap'));
    await waitFor(() => expect(calls.filter((c) => c.method === 'PUT').pop()?.body?.autoTranslate).toBe(false));
    await fireEvent.press(screen.getByLabelText('Incoming messages Auto'));
    await waitFor(() => expect(calls.filter((c) => c.method === 'PUT').pop()?.body?.autoTranslate).toBe(true));
  });

  test('My language opens the language page and saves translateTo', async () => {
    const { calls } = await openPage();
    await fireEvent.press(await screen.findByLabelText('My language'));
    expect(await screen.findByTestId('translate-language-page')).toBeTruthy();
    expect(screen.queryByLabelText('Use for all my chats')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Japanese'));
    await waitFor(() => expect(calls.filter((c) => c.method === 'PUT').pop()?.body?.translateTo).toBe('ja'));
    expect(await screen.findByText('Japanese')).toBeTruthy();
  });

  test('Write to and "You wrote" are kept on the device', async () => {
    const { prefsStore } = await openPage();
    await fireEvent.press(await screen.findByLabelText('Write to people in Ask each time'));
    await fireEvent(screen.getByLabelText('Show "You wrote"'), 'valueChange', false);
    await waitFor(async () => {
      const p = await prefsStore.get();
      expect(p.writeTo).toBe('ask');
      expect(p.showYouWrote).toBe(false);
    });
  });
});
