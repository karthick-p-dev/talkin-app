import { fireEvent, render, screen } from '@testing-library/react-native';
import App from '../../App';
import { ApiClient } from '../api/client';
import { MemoryTokenStore } from '../api/tokenStore';
import { EmailAuthProvider } from '../auth/AuthProvider';
import { MemoryPrefsStore } from '../prefs';
import { pseudo } from './pseudo';
import { LANGUAGES } from '../data/languages';
import { APP_LANGUAGES, PSEUDO, setAppLanguage } from './index';

const me = {
  id: 1, username: 'me', displayName: 'Karthick', nativeLang: 'ta', learningLangs: ['en'],
  country: 'IN', intro: null, interests: [], autoTranslate: true, appLanguage: 'en', translateTo: null,
};
const NAMES = [...APP_LANGUAGES, ...LANGUAGES].flatMap((l) => `${l.english} ${l.native}`.split(/\s+/));
const DATA = new Set(['Karthick', 'Talkin', 'me', 'Pseudo', 'dev', 'only', ...NAMES]);

afterEach(() => setAppLanguage('en'));

function plainWords(): string[] {
  const out: string[] = [];
  const walk = (n: any) => {
    if (!n) return;
    if (typeof n === 'string') out.push(n);
    else if (n.props) {
      for (const k of ['accessibilityLabel', 'accessibilityHint', 'placeholder']) if (typeof n.props[k] === 'string') out.push(n.props[k]);
      (n.children ?? []).forEach(walk);
    }
  };
  walk(screen.toJSON());
  return out.flatMap((s) => s.match(/[\p{L}]+/gu) ?? []).filter((w) => /^[A-Za-z]{3,}$/.test(w)).filter((w) => !DATA.has(w));
}

test('main screens in en-XA have no plain English word left', async () => {
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const fetchFn = jest.fn(async (url: string) => {
    if (url.endsWith('/api/users/me')) return new Response(JSON.stringify(me));
    if (url.endsWith('/translation-usage')) return new Response(JSON.stringify({ usedToday: 1, limit: 10 }));
    return new Response('[]');
  });
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  const e = new EmailAuthProvider();
  const prefs = new MemoryPrefsStore();
  await prefs.set({ ...(await prefs.get()), appLanguage: PSEUDO });
  await render(<App store={store} api={api} providers={{ google: e, meta: e, email: e }} prefsStore={prefs} />);
  await screen.findAllByText(/^\[/);
  const leaks: Record<string, string[]> = { home: plainWords() };
  for (const tab of ['Moments', 'Party', 'Chats', 'Me']) {
    await fireEvent.press(await screen.findByLabelText(pseudo(tab)));
    await new Promise((r) => setTimeout(r, 30));
    leaks[tab] = plainWords();
  }
  await fireEvent.press(await screen.findByLabelText(pseudo('Settings')));
  leaks.settings = plainWords();
  await fireEvent.press(await screen.findByLabelText(pseudo('Languages')));
  leaks.languages = plainWords();
  await fireEvent.press(await screen.findByLabelText(pseudo('App language')));
  leaks.choose = plainWords();
  expect(leaks).toEqual({ home: [], Moments: [], Party: [], Chats: [], Me: [], settings: [], languages: [], choose: [] });
});
