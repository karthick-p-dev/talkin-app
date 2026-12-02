import { render, screen } from '@testing-library/react-native';
import App from './App';
import { API_URL } from './src/config';

test('renders the root screen', async () => {
  await render(<App />);
  expect(screen.getAllByText('Talkin').length).toBeGreaterThan(0);
});

test('API_URL has a default', () => {
  expect(API_URL).toMatch(/^https?:\/\//);
});
