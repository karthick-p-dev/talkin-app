import { flagOf } from './flag';

test('flagOf maps codes and known names, else empty', () => {
  expect(flagOf('IN')).toBe('🇮🇳');
  expect(flagOf('spain')).toBe('🇪🇸');
  expect(flagOf('Atlantis')).toBe('');
  expect(flagOf(null)).toBe('');
});
