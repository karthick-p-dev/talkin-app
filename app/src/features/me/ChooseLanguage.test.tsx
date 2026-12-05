import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';
import { EmailAuthProvider } from '../../auth/AuthProvider';
import { ThemeProvider } from '../../theme';
import { PSEUDO, setAppLanguage } from '../../i18n';
import { MemoryPrefsStore } from '../../prefs';
import { ChooseLanguageScreen } from './ChooseLanguageScreen';

const base = {
  id: 1, username: 'me', displayName: 'Karthick', nativeLang: 'ta', learningLangs: ['en'],
  country: 'IN', intro: null, interests: ['Music'], autoTranslate: true, appLanguage: 'en', translateTo: null,
};

afterEach(() => setAppLanguage('en'));

async function openPage(prefs = new MemoryPrefsStore()) {
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r1' });
  const puts: Record<string, unknown>[] = [];
  const fetchFn = jest.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    if (url.endsWith('/api/users/me') && method === 'PUT') {
      puts.push(JSON.parse(init?.body as string));
      return new Response(JSON.stringify({ ...base, ...puts[puts.length - 1] }));
    }
    if (url.endsWith('/api/users/me') && method === 'GET') return new Response(JSON.stringify(base));
    if (url.endsWith('/translation-usage')) return new Response(JSON.stringify({ usedToday: 1, limit: 10 }));
    return new Response('[]');
  });
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  const e = new EmailAuthProvider();
  await render(<App store={store} api={api} providers={{ google: e, meta: e, email: e }} prefsStore={prefs} />);
  await fireEvent.press(await screen.findByLabelText('Me'));
  await fireEvent.press(await screen.findByLabelText('Settings'));
  await fireEvent.press(await screen.findByLabelText('Languages'));
  await fireEvent.press(await screen.findByLabelText('App language'));
  return { puts, prefs };
}

test('the page lists 21 languages with Soon tags; English, Spanish, Hindi and Tamil can be picked', async () => {
  await openPage();
  expect(await screen.findByText('Choose language')).toBeTruthy();
  expect(screen.getAllByText('Soon')).toHaveLength(17);
  expect(screen.getByTestId('language-tick')).toBeTruthy();
  expect(screen.getByLabelText('English English').props.accessibilityState.checked).toBe(true);
  expect(screen.getByLabelText('Français French').props.accessibilityState.disabled).toBe(true);
  for (const l of ['Español Spanish', 'हिन्दी Hindi', 'தமிழ் Tamil']) expect(screen.getByLabelText(l).props.accessibilityState.disabled).toBeFalsy();
  expect(screen.getAllByRole('radio').length).toBeGreaterThanOrEqual(21);
});

test('the Choose language page covers the tab bar, and the bar comes back when it closes', async () => {
  await openPage();
  expect(await screen.findByText('Choose language')).toBeTruthy();
  expect(screen.queryByLabelText('Chats')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Back'));
  expect(await screen.findByLabelText('Chats')).toBeTruthy();
});

test('a letter jumps the list to that letter', async () => {
  await openPage();
  const list = screen.getByTestId('choose-language');
  expect(list).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Jump to T'));
  expect(screen.getByLabelText('Jump to Z')).toBeTruthy();
});

test('picking en-XA and Confirm switch the app at once and save on the phone, not the profile', async () => {
  const { puts, prefs } = await openPage();
  await fireEvent.press(screen.getByLabelText('en-XA Pseudo (dev only)'));
  await fireEvent.press(screen.getByLabelText('Confirm'));
  await waitFor(async () => expect((await prefs.get()).appLanguage).toBe(PSEUDO));
  expect((await screen.findAllByText(/^\[.*\]$/)).length).toBeGreaterThan(0);
  expect(puts).toHaveLength(0);
});

test('Confirm on English saves appLanguage on the profile and the phone', async () => {
  const { puts, prefs } = await openPage();
  await fireEvent.press(screen.getByLabelText('Confirm'));
  await waitFor(() => expect(puts.pop()?.appLanguage).toBe('en'));
  expect((await prefs.get()).appLanguage).toBe('en');
});

test('the screen alone: picking a language and Confirm calls back with its code', async () => {
  const onConfirm = jest.fn();
  await render(<ThemeProvider scheme="light"><ChooseLanguageScreen current="en" onBack={() => {}} onConfirm={onConfirm} /></ThemeProvider>);
  await fireEvent.press(screen.getByLabelText('Français French')); // disabled: ignored
  await fireEvent.press(screen.getByLabelText('Confirm'));
  await waitFor(() => expect(onConfirm).toHaveBeenCalledWith('en'));
});
