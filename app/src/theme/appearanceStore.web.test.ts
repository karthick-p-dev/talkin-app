import { DeviceAppearanceStore } from './appearanceStore.web';

function fakeStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

test('web appearance store defaults to system, saves and ignores junk', async () => {
  const s = fakeStorage();
  const store = new DeviceAppearanceStore(s);
  expect(await store.get()).toBe('system');
  await store.set('dark');
  expect(await new DeviceAppearanceStore(s).get()).toBe('dark');
  s.setItem('talkin.appearance', 'purple');
  expect(await store.get()).toBe('system');
});
