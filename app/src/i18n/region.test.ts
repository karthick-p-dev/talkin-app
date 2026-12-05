import { i18n, setAppLanguage } from './index';
import { languageName, regionName } from './region';
import { countryName } from '../data/countries';

afterEach(async () => {
  await i18n.changeLanguage('en');
});

test('country names stay English in English', () => {
  expect(regionName('ES', 'Spain')).toBe('Spain');
  expect(countryName('BR')).toBe('Brazil');
});

test('country names follow the app language when the phone knows them, else fall back to English', async () => {
  await i18n.changeLanguage('es');
  expect(regionName('ES', 'Spain')).toBe('España');
  expect(countryName('DE')).toBe('Alemania');
  await i18n.changeLanguage('xx-nope');
  expect(regionName('ES', 'Spain')).toBe('Spain');
});

test('the dev pseudo language shows country names in accented brackets', async () => {
  await setAppLanguage('en-XA');
  expect(regionName('ES', 'Spain')).toMatch(/^\[.*\]$/);
  expect(regionName('ES', 'Spain')).not.toBe('Spain');
});

test('language names follow the app language and start with a capital letter', async () => {
  expect(languageName('es', 'Spanish')).toBe('Spanish');
  await i18n.changeLanguage('es');
  expect(languageName('es', 'Spanish')).toBe('Español');
  expect(languageName('en', 'English')).toBe('Inglés');
  await i18n.changeLanguage('xx-nope');
  expect(languageName('es', 'Spanish')).toBe('Spanish');
});
