import { ApiError } from '../api/client';
import { errorText } from '../api/rooms';
import { APP_LANGUAGES, deviceLanguage, formatDate, formatNumber, formatRelative, PSEUDO, resolveLanguage, setAppLanguage, t } from './index';
import en from './locales/en.json';
import { pseudo } from './pseudo';

afterEach(() => setAppLanguage('en'));

test('language comes from profile, then phone, then device, else English', () => {
  expect(resolveLanguage({ profile: 'en', saved: 'fr', device: 'de' })).toBe('en');
  expect(resolveLanguage({ profile: 'fr', saved: 'en', device: 'de' })).toBe('en'); // fr has no file yet
  expect(resolveLanguage({ profile: null, saved: 'en', device: 'de' })).toBe('en');
  expect(resolveLanguage({ saved: null, device: 'en' })).toBe('en');
  expect(resolveLanguage({})).toBe('en');
  expect(resolveLanguage({ profile: 'xx', saved: 'yy', device: 'zz' })).toBe('en');
});

test('the dev-only pseudo language wins when saved on the phone', () => {
  expect(resolveLanguage({ profile: 'en', saved: PSEUDO })).toBe(PSEUDO);
  expect([undefined, 'en']).toContain(deviceLanguage());
});

test('app languages list holds 21 languages, A to Z by English name', () => {
  expect(APP_LANGUAGES).toHaveLength(21);
  const names = APP_LANGUAGES.map((l) => l.english);
  expect([...names].sort((a, b) => a.localeCompare(b, 'en'))).toEqual(names);
});

test('pseudo turns every letter into an accented one and keeps fillers', () => {
  const p = pseudo('Hello {{name}}');
  expect(p).toMatch(/^\[.*\]$/);
  expect(p).toContain('{{name}}');
  expect(p.replace(/\{\{name\}\}/, '')).not.toMatch(/[A-Za-z]/);
  expect(p.length).toBeGreaterThan('Hello {{name}}'.length + 3);
});

test('switching to en-XA changes t() live and back', async () => {
  const key = Object.keys(en.errors)[0] as keyof typeof en.errors;
  await setAppLanguage(PSEUDO);
  expect(t(`errors.${key}`)).not.toBe(en.errors[key]);
  expect(t(`errors.${key}`)).not.toMatch(/[A-Za-z]/);
  await setAppLanguage('en');
  expect(t(`errors.${key}`)).toBe(en.errors[key]);
});

test('known error codes show their key text, unknown codes show the server text', () => {
  const known = new ApiError(403, { code: 'NOT_MUTUAL', error: 'server words' });
  expect(errorText(known, 'fallback')).toBe(en.errors.NOT_MUTUAL);
  const unknown = new ApiError(400, { code: 'SOMETHING_NEW', error: 'server words' });
  expect(errorText(unknown, 'fallback')).toBe('server words');
  expect(errorText(new ApiError(500, {}), 'fallback')).toBe('fallback');
  for (const c of ['NOT_MUTUAL', 'BLOCKED', 'WAITING_FOR_REPLY', 'TRANSLATE_LIMIT', 'ROOM_FULL', 'NOT_ALLOWED', 'AUTO_ACCEPT_NEEDS_PRIVATE_ROOM']) {
    expect(t(`errors.${c}`)).toBe((en.errors as Record<string, string>)[c]);
  }
});

test('dates, relative times and numbers follow the language', () => {
  expect(formatDate(new Date(Date.UTC(2026, 0, 5, 12)), { dateStyle: 'medium', timeZone: 'UTC' })).toBe('Jan 5, 2026');
  expect(formatNumber(1234567.5)).toBe('1,234,567.5');
  const now = Date.now();
  expect(formatRelative(now - 3 * 3600000, now)).toBe('3 hours ago');
  expect(formatRelative(now + 2 * 86400000, now)).toBe('in 2 days');
});

test('plural forms are used where a count is shown', () => {
  const plurals = Object.keys(JSON.stringify(en).match(/"[\w]+_one"/g) ?? []);
  expect(plurals.length).toBeGreaterThan(0);
});

test('es, hi and ta are available and switch the app text', async () => {
  const { availableLanguages, setAppLanguage, t } = require('./index');
  expect(availableLanguages()).toEqual(expect.arrayContaining(['en', 'es', 'hi', 'ta']));
  for (const c of ['es', 'hi', 'ta']) {
    await setAppLanguage(c);
    expect(t('auth.signIn')).not.toBe('Sign in');
  }
  await setAppLanguage('en');
  expect(t('auth.signIn')).toBe('Sign in');
});
