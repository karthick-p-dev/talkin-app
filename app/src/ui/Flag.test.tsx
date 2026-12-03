import { render, screen } from '@testing-library/react-native';
import { Flag, flagLabel } from './Flag';

test('shows flag and code for a name or a code', () => {
  expect(flagLabel('Spain')).toBe('🇪🇸 ES');
  expect(flagLabel('jp')).toBe('🇯🇵 JP');
});

test('unknown country shows as typed, empty shows nothing', () => {
  expect(flagLabel('Atlantis')).toBe('Atlantis');
  expect(flagLabel('')).toBe('');
});

test('Flag renders text', async () => {
  await render(<Flag country="India" />);
  expect(screen.getByTestId('flag').props.children).toBe('🇮🇳 IN');
});
