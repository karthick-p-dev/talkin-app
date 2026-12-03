import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';
import { ThemeProvider } from '../../theme';
import { GenderAgeBadge } from '../../ui';

const badge = (g?: string, age?: number) =>
  render(<ThemeProvider scheme="light"><GenderAgeBadge gender={g} age={age} /></ThemeProvider>);

const year = new Date().getFullYear();
const base = {
  id: 1, username: 'me', displayName: 'Karthick', nativeLang: 'ta', learningLangs: ['en'], country: 'IN', intro: 'hi',
  interests: ['Music'], avatar: { initials: 'KA', color: '#123456' }, gender: 'female', birthYear: 1998, age: year - 1998,
  canChangeGender: true, canChangeBirthYear: true, canChangeCountry: true, detectedCountry: 'IN', detectedRegion: 'Kerala',
};

async function open(me: Record<string, unknown> = base) {
  let current = me;
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const fetchFn = jest.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith('/api/users/me') && init.method === 'PUT') {
      const b = JSON.parse(init.body as string);
      current = { ...current, ...b, age: year - b.birthYear, canChangeBirthYear: b.birthYear !== current.birthYear ? false : current.canChangeBirthYear };
      return new Response(JSON.stringify(current));
    }
    if (url.endsWith('/api/users/me')) return new Response(JSON.stringify(current));
    if (url.endsWith('/api/users/1')) return new Response(JSON.stringify({ ...current, followersCount: 0, followingCount: 0 }));
    if (url.includes('/api/users/discover'))
      return new Response(JSON.stringify([{ id: 2, username: 'luna', displayName: 'Luna', avatar: { initials: 'LU', color: '#fff' }, country: 'ES', nativeLang: 'es', learningLangs: [], gender: 'female', age: 27 }, { id: 3, username: 'x', displayName: 'Ex', avatar: { initials: 'EX', color: '#fff' }, nativeLang: 'es', learningLangs: [] }]));
    return new Response('[]');
  }) as unknown as jest.Mock;
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} />);
  return { fetchFn };
}

async function openBasic() {
  await fireEvent.press(await screen.findByLabelText('Me'));
  await fireEvent.press(await screen.findByLabelText('Settings'));
  await fireEvent.press(await screen.findByLabelText('Basic information'));
}

test('Home cards show a badge only when gender or age is known', async () => {
  await open();
  expect(await screen.findByText('Luna')).toBeTruthy();
  expect(screen.getAllByTestId('gender-age-badge')).toHaveLength(1);
  expect(screen.getByText('27')).toBeTruthy();
  expect(screen.getByTestId('icon-female')).toBeTruthy();
});

test('Me shows the badge with the age and the flag', async () => {
  await open();
  await fireEvent.press(await screen.findByLabelText('Me'));
  expect(await screen.findByText(String(year - 1998))).toBeTruthy();
  expect(screen.getByTestId('icon-female')).toBeTruthy();
  expect(screen.getByTestId('profile-facts').props.children).toBe('🇮🇳 IN');
});

test('Basic information shows hints, saves a changed birth year, then locks it', async () => {
  const { fetchFn } = await open();
  await openBasic();
  expect(await screen.findByText('@me')).toBeTruthy();
  expect(screen.getByText('Detected: Kerala, India')).toBeTruthy();
  expect(screen.getAllByText('You can change this once')).toHaveLength(3);
  await fireEvent.press(screen.getByLabelText('Birth year'));
  await fireEvent.press(screen.getByLabelText('1997'));
  await fireEvent.press(screen.getByText('Save'));
  await waitFor(() => expect(screen.queryByText('Basic information')).toBeTruthy());
  const put = fetchFn.mock.calls.find((c) => c[1]?.method === 'PUT');
  expect(JSON.parse(put[1].body)).toMatchObject({ displayName: 'Karthick', birthYear: 1997, gender: 'female', country: 'IN', nativeLang: 'ta', intro: 'hi' });
  await fireEvent.press(screen.getByLabelText('Basic information'));
  expect(await screen.findByText('Already changed')).toBeTruthy();
  expect(screen.getByLabelText('Birth year').props.accessibilityState.disabled).toBe(true);
  expect(screen.getAllByText('You can change this once')).toHaveLength(2);
});

test('display name stays editable when everything else is locked', async () => {
  const { fetchFn } = await open({ ...base, canChangeGender: false, canChangeBirthYear: false, canChangeCountry: false });
  await openBasic();
  expect(await screen.findAllByText('Already changed')).toHaveLength(3);
  await fireEvent.changeText(screen.getByLabelText('Display name'), 'Kay');
  await fireEvent.press(screen.getByText('Save'));
  await waitFor(() => expect(fetchFn.mock.calls.some((c) => c[1]?.method === 'PUT')).toBe(true));
  expect(JSON.parse(fetchFn.mock.calls.find((c) => c[1]?.method === 'PUT')[1].body).displayName).toBe('Kay');
});

test('shows an error when saving fails', async () => {
  const { fetchFn } = await open();
  await openBasic();
  await screen.findByText('@me');
  fetchFn.mockImplementationOnce(async () => new Response('{}', { status: 409 }));
  await fireEvent.press(screen.getByText('Save'));
  expect(await screen.findByText('Could not save. Please try again.')).toBeTruthy();
});

describe('GenderAgeBadge', () => {
  test.each([
    ['female', 'female', '#FF4FA3'],
    ['male', 'male', '#0A84FF'],
    ['other', 'male-female', '#EF4444'],
  ])('%s shows the %s symbol and age on a solid pill', async (g, icon, bg) => {
    await badge(g, 28);
    expect(screen.getByTestId(`icon-${icon}`)).toBeTruthy();
    expect(screen.getByText('28')).toBeTruthy();
    expect(screen.getByTestId('gender-age-badge').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ backgroundColor: bg })]),
    );
  });
  test('unknown gender shows the age on a grey pill without an icon', async () => {
    await badge(undefined, 30);
    expect(screen.getByText('30')).toBeTruthy();
    expect(screen.queryByTestId('icon-female')).toBeNull();
    expect(screen.queryByTestId('icon-male')).toBeNull();
    expect(screen.queryByTestId('icon-male-female')).toBeNull();
  });
  test('is hidden when both are unknown', async () => {
    await badge();
    expect(screen.queryByTestId('gender-age-badge')).toBeNull();
  });
});
