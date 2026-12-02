import { ApiClient, ApiError } from './client';
import { MemoryTokenStore } from './tokenStore';

const json = (status: number, body?: unknown) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
    json: async () => body,
  }) as Response;

async function setup(handler: (url: string, init: RequestInit) => Response) {
  const store = new MemoryTokenStore();
  await store.set({ accessToken: 'old-a', refreshToken: 'old-r' });
  const fetchMock = jest.fn(async (url: any, init: any) => handler(url, init));
  const client = new ApiClient(store, 'http://x', fetchMock as any);
  return { store, fetchMock, client };
}

const auth = (init: RequestInit) =>
  (init.headers as Record<string, string>).Authorization;

test('sends Bearer token', async () => {
  const { client, fetchMock } = await setup(() => json(200, { ok: 1 }));
  expect(await client.get('/api/users/me')).toEqual({ ok: 1 });
  expect(auth(fetchMock.mock.calls[0][1])).toBe('Bearer old-a');
});

test('sends no Authorization header without tokens', async () => {
  const { client, store, fetchMock } = await setup(() => json(200, {}));
  await store.clear();
  await client.get('/api/x');
  expect(auth(fetchMock.mock.calls[0][1])).toBeUndefined();
});

test('401 refreshes once, stores new pair and retries', async () => {
  const { client, store, fetchMock } = await setup((url, init) => {
    if (url.endsWith('/api/auth/refresh')) {
      expect(JSON.parse(init.body as string)).toEqual({ refreshToken: 'old-r' });
      return json(200, { token: 'new-a', refreshToken: 'new-r' });
    }
    return auth(init) === 'Bearer new-a' ? json(200, { done: true }) : json(401);
  });
  expect(await client.get('/api/users/me')).toEqual({ done: true });
  expect(fetchMock).toHaveBeenCalledTimes(3);
  expect(await store.get()).toEqual({ accessToken: 'new-a', refreshToken: 'new-r' });
});

test('failed refresh clears tokens and throws 401', async () => {
  const { client, store, fetchMock } = await setup((url) =>
    url.endsWith('/api/auth/refresh') ? json(401) : json(401),
  );
  await expect(client.get('/api/users/me')).rejects.toMatchObject({ status: 401 });
  expect(await store.get()).toBeNull();
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

test('retry that still returns 401 does not refresh again', async () => {
  const { client, fetchMock } = await setup((url) =>
    url.endsWith('/api/auth/refresh')
      ? json(200, { token: 'n', refreshToken: 'n' })
      : json(401),
  );
  await expect(client.get('/api/x')).rejects.toBeInstanceOf(ApiError);
  expect(fetchMock).toHaveBeenCalledTimes(3);
});

test('parallel 401s share one refresh', async () => {
  const { client, fetchMock } = await setup((url, init) => {
    if (url.endsWith('/api/auth/refresh'))
      return json(200, { token: 'new-a', refreshToken: 'new-r' });
    return auth(init) === 'Bearer new-a' ? json(200, {}) : json(401);
  });
  await Promise.all([client.get('/a'), client.get('/b')]);
  const refreshCalls = fetchMock.mock.calls.filter((c) =>
    String(c[0]).endsWith('/api/auth/refresh'),
  );
  expect(refreshCalls).toHaveLength(1);
});

test('non-401 errors throw ApiError without refresh', async () => {
  const { client, fetchMock } = await setup(() => json(404, { code: 'NOT_FOUND' }));
  await expect(client.get('/api/x')).rejects.toMatchObject({
    status: 404,
    body: { code: 'NOT_FOUND' },
  });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
