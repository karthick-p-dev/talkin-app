import { SecureTokenStore } from './secureTokenStore.web';

function fakeStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

test('web token store saves, reads and clears tokens', async () => {
  const store = new SecureTokenStore(fakeStorage());
  expect(await store.get()).toBeNull();
  await store.set({ accessToken: 'a', refreshToken: 'r' });
  expect(await store.get()).toEqual({ accessToken: 'a', refreshToken: 'r' });
  await store.clear();
  expect(await store.get()).toBeNull();
});
