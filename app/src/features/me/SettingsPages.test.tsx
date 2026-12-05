import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';
import { EmailAuthProvider } from '../../auth/AuthProvider';
import { MemoryPrefsStore } from '../../prefs';

const base = {
  id: 1, username: 'me', displayName: 'Karthick', nativeLang: 'ta', learningLangs: ['en'],
  country: 'IN', intro: null, interests: ['Music'], autoTranslate: true, appLanguage: 'en', translateTo: null,
};

async function setup(opts: { login?: unknown; signedIn?: boolean; prefs?: MemoryPrefsStore; slowPut?: boolean } = {}) {
  const store = new MemoryTokenStore();
  if (opts.signedIn !== false) await store.set({ accessToken: 'a', refreshToken: 'r1' });
  let me: Record<string, unknown> = { ...base };
  const calls: { method: string; url: string; body?: Record<string, unknown> }[] = [];
  const fetchFn = jest.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(init.body as string) : undefined;
    calls.push({ method, url, body });
    if (url.endsWith('/api/users/me') && method === 'PUT') {
      if (opts.slowPut) await new Promise((r) => setTimeout(r, 50));
      me = { ...me, ...body };
      return new Response(JSON.stringify(me));
    }
    if (url.endsWith('/api/users/me') && method === 'GET') return new Response(JSON.stringify(me));
    if (url.endsWith('/api/users/me/translation-usage')) return new Response(JSON.stringify({ usedToday: 120, limit: 10000 }));
    if (url.endsWith('/api/users/me/hibernate') || url.endsWith('/api/auth/logout')) return new Response('{}');
    if (url.endsWith('/api/users/me') && method === 'DELETE') return new Response(null, { status: 204 });
    if (url.endsWith('/api/feedback')) return new Response('{"id":1}', { status: 201 });
    if (url.endsWith('/api/auth/login')) return new Response(JSON.stringify(opts.login ?? { token: 't', refreshToken: 'r' }));
    return new Response('[]');
  }) as unknown as jest.Mock;
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  const providers = { google: new EmailAuthProvider(), meta: new EmailAuthProvider(), email: new EmailAuthProvider() };
  await render(<App store={store} api={api} providers={providers} prefsStore={opts.prefs ?? new MemoryPrefsStore()} />);
  return { calls, store };
}

async function openSettingsRow(label: string) {
  await fireEvent.press(await screen.findByLabelText('Me'));
  await fireEvent.press(await screen.findByLabelText('Settings'));
  await fireEvent.press(await screen.findByLabelText(label));
}

test('Languages: adding French to learning is saved and Back returns to Settings', async () => {
  const { calls } = await setup();
  await openSettingsRow('Languages');
  await fireEvent.press(await screen.findByLabelText('Learn French'));
  await waitFor(() => expect(calls.find((c) => c.method === 'PUT')?.body?.learningLangs).toEqual(['en', 'fr']));
  await fireEvent.press(screen.getByLabelText('Back'));
  expect(await screen.findByText('Log Out')).toBeTruthy();
});

test('Languages: translate into, auto-translate and app language are saved', async () => {
  const { calls } = await setup();
  await openSettingsRow('Languages');
  await fireEvent.press(await screen.findByLabelText('Translate into English'));
  await waitFor(() => expect(calls.filter((c) => c.method === 'PUT').pop()?.body?.translateTo).toBe('en'));
  await fireEvent(screen.getByLabelText('Auto-translate'), 'valueChange', false);
  await waitFor(() => expect(calls.filter((c) => c.method === 'PUT').pop()?.body?.autoTranslate).toBe(false));
  await fireEvent.press(screen.getByLabelText('App language'));
  await fireEvent.press(await screen.findByLabelText('English English'));
  await fireEvent.press(screen.getByLabelText('Confirm'));
  await waitFor(() => expect(calls.filter((c) => c.method === 'PUT').pop()?.body?.appLanguage).toBe('en'));
});

test('Languages shows how much was translated today', async () => {
  await setup();
  await openSettingsRow('Languages');
  expect(await screen.findByText('Translated today: 120 of 10000')).toBeTruthy();
});

test('Languages: two quick taps both stick (the second save keeps the first change)', async () => {
  const { calls } = await setup({ slowPut: true });
  await openSettingsRow('Languages');
  await fireEvent.press(await screen.findByLabelText('Learn French'));
  await fireEvent.press(screen.getByLabelText('Translate into English'));
  await waitFor(() => {
    const last = calls.filter((c) => c.method === 'PUT').pop()?.body;
    expect(last?.learningLangs).toEqual(['en', 'fr']);
    expect(last?.translateTo).toBe('en');
  });
});

test('Notifications switches are saved on the device', async () => {
  const prefs = new MemoryPrefsStore();
  await setup({ prefs });
  await openSettingsRow('Notifications');
  await fireEvent(await screen.findByLabelText('New followers'), 'valueChange', false);
  await waitFor(async () => expect((await prefs.get()).notifyFollowers).toBe(false));
  expect((await prefs.get()).notifyMessages).toBe(true);
});

test('Feedback posts the text and shows Thanks', async () => {
  const { calls } = await setup();
  await openSettingsRow('Feedback');
  await fireEvent.changeText(await screen.findByLabelText('Tell us what you think'), 'Love it');
  await fireEvent.press(screen.getByText('Send'));
  expect(await screen.findByText('Thanks')).toBeTruthy();
  expect(calls.find((c) => c.url.endsWith('/api/feedback'))?.body).toEqual({ text: 'Love it' });
});

test('Account shows email and method, Hibernate confirms then signs out', async () => {
  const prefs = new MemoryPrefsStore({ notifyMessages: true, notifyFollowers: true, writeTo: 'their', showYouWrote: true, account: { method: 'email', email: 'k@x.com' } });
  const { calls, store } = await setup({ prefs });
  await openSettingsRow('Account');
  expect(await screen.findByText('k@x.com')).toBeTruthy();
  expect(screen.getAllByText('Email')).toHaveLength(2);
  await fireEvent.press(screen.getByText('Hibernate account'));
  expect(await screen.findByText(/Nobody can find or message you/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Hibernate my account'));
  await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url.endsWith('/api/users/me/hibernate'))).toBe(true));
  expect(await screen.findByText('Continue with email')).toBeTruthy();
  expect(await store.get()).toBeNull();
});

test('Delete needs typing DELETE; Cancel keeps the user signed in', async () => {
  const { calls, store } = await setup();
  await openSettingsRow('Account');
  await fireEvent.press(await screen.findByText('Delete account'));
  expect(await screen.findByText(/gone for good after 30 days/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Cancel'));
  expect(await screen.findByText('Delete account')).toBeTruthy();
  expect(await store.get()).not.toBeNull();
  await fireEvent.press(screen.getByText('Delete account'));
  await fireEvent.press(screen.getByText('Delete my account'));
  expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
  await fireEvent.changeText(screen.getByLabelText('Type DELETE to confirm'), 'DELETE');
  await fireEvent.press(screen.getByText('Delete my account'));
  await waitFor(() => expect(calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/api/users/me'))).toBe(true));
  expect(await screen.findByText('Continue with email')).toBeTruthy();
});

test.each([
  ['hibernate', 'Welcome back'],
  ['delete', 'Deletion cancelled'],
])('Signing in to a %s account shows the sheet', async (reactivated, title) => {
  await setup({ signedIn: false, login: { token: 't', refreshToken: 'r', reactivated } });
  await fireEvent.press(await screen.findByText('Continue with email'));
  await fireEvent.changeText(screen.getByLabelText('Email'), 'k@x.com');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'pw');
  await fireEvent.press(screen.getByText('Sign in'));
  expect(await screen.findByText(title)).toBeTruthy();
  expect(screen.getByText('Your account is active again.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Continue'));
  expect(screen.queryByTestId('welcome-sheet')).toBeNull();
});
