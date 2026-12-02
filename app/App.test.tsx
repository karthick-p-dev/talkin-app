import { render, screen } from '@testing-library/react-native';
import App from './App';
import { MemoryTokenStore } from './src/api/tokenStore';
import { API_URL } from './src/config';

test('renders the root screen', async () => {
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  await render(<App store={store} />);
  expect((await screen.findAllByText('Talkin')).length).toBeGreaterThan(0);
});

test('API_URL has a default', () => {
  expect(API_URL).toMatch(/^https?:\/\//);
});
