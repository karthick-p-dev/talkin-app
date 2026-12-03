import { fireEvent, render, screen } from '@testing-library/react-native';
import App from '../../../App';
import { ApiClient } from '../../api/client';
import { MemoryTokenStore } from '../../api/tokenStore';
import { MemoryAppearanceStore } from '../../theme';
import { darkColors, lightColors } from '../../theme/tokens';

let mockPhone: 'light' | 'dark' = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockPhone }));
afterEach(() => {
  mockPhone = 'light';
});

const full = {
  id: 1, username: 'me', displayName: 'Karthick', nativeLang: 'ta', learningLangs: ['en'],
  country: 'IN', intro: 'Hi', interests: ['Music'], avatar: { initials: 'KA', color: '#123456' },
};

async function open(me: object, appearanceStore = new MemoryAppearanceStore()) {
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  const fetchFn = jest.fn(async (url: string) => {
    if (url.endsWith('/api/users/me')) return new Response(JSON.stringify(me));
    return new Response('[]');
  }) as unknown as jest.Mock;
  const api = new ApiClient(store, 'http://x', fetchFn as unknown as typeof fetch);
  await render(<App store={store} api={api} appearanceStore={appearanceStore} />);
  await fireEvent.press(await screen.findByLabelText('Me'));
  return { appearanceStore };
}

const surfaceOf = () => JSON.stringify(screen.toJSON());

test('Appearance row opens System, Light, Dark with a check on the current one', async () => {
  await open(full);
  await fireEvent.press(await screen.findByLabelText('Settings'));
  await fireEvent.press(await screen.findByLabelText('Appearance'));
  for (const t of ['System', 'Light', 'Dark']) expect(screen.getByLabelText(t)).toBeTruthy();
  expect(screen.getByLabelText('System').props.accessibilityState.checked).toBe(true);
  expect(screen.getAllByTestId('icon-checkmark')).toHaveLength(1);
});

test('choosing Dark repaints the app and is saved', async () => {
  const { appearanceStore } = await open(full);
  await fireEvent.press(await screen.findByLabelText('Settings'));
  await fireEvent.press(await screen.findByLabelText('Appearance'));
  expect(surfaceOf()).toContain(lightColors.surface);
  await fireEvent.press(screen.getByLabelText('Dark'));
  expect(surfaceOf()).toContain(darkColors.surface);
  expect(surfaceOf()).not.toContain(lightColors.surface);
  expect(screen.getByLabelText('Dark').props.accessibilityState.checked).toBe(true);
  expect(await appearanceStore.get()).toBe('dark');
});

test('a saved Dark choice is restored on start', async () => {
  await open(full, new MemoryAppearanceStore('dark'));
  expect(surfaceOf()).toContain(darkColors.surface);
});

test('System follows the phone', async () => {
  mockPhone = 'dark';
  await open(full);
  expect(surfaceOf()).toContain(darkColors.surface);
});

test('full profile shows no progress card', async () => {
  await open(full);
  expect(await screen.findByText('Karthick')).toBeTruthy();
  expect(screen.queryByText(/complete/)).toBeNull();
  expect(screen.queryByText('Finish')).toBeNull();
});

test('missing interests: card says Add interests; Finish opens setup step 2 with data kept', async () => {
  await open({ ...full, interests: [] });
  expect(await screen.findByText('Profile 80% complete')).toBeTruthy();
  expect(screen.getByText('Add interests')).toBeTruthy();
  await fireEvent.press(screen.getByText('Finish'));
  expect(await screen.findByText('Step 2 of 2')).toBeTruthy();
  expect(screen.getByDisplayValue('Hi')).toBeTruthy();
});

test('missing name sends Finish to step 1', async () => {
  await open({ ...full, displayName: null, interests: [] });
  await fireEvent.press(await screen.findByText('Finish'));
  expect(await screen.findByText('Step 1 of 2')).toBeTruthy();
});
