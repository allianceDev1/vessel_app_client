import { createCentralAuthClient } from './centralAuthClient';

const options = {
  authApiUrl: 'https://auth.example.test',
  authPortalUrl: 'https://portal.example.test',
  clientId: 'service-web',
};

function response(status, data = {}) {
  return { status, ok: status >= 200 && status < 300, json: async () => ({ data }) };
}

const originalFetch = global.fetch;
const originalLocks = Object.getOwnPropertyDescriptor(navigator, 'locks');

afterEach(() => {
  global.fetch = originalFetch;
  if (originalLocks) Object.defineProperty(navigator, 'locks', originalLocks);
  else delete navigator.locks;
});

test('serializes rotating cookie requests from separate client instances', async () => {
  let queued = Promise.resolve();
  const request = jest.fn((_key, run) => {
    const result = queued.then(run);
    queued = result.catch(() => {});
    return result;
  });
  Object.defineProperty(navigator, 'locks', { configurable: true, value: { request } });

  let refreshing = false;
  global.fetch = jest.fn(async (url) => {
    if (url.endsWith('/csrf')) return response(200, { csrf_token: 'csrf' });
    expect(refreshing).toBe(false);
    refreshing = true;
    await new Promise((resolve) => setTimeout(resolve, 0));
    refreshing = false;
    return response(200, { access_token: 'new-access' });
  });

  const clients = [createCentralAuthClient(options), createCentralAuthClient(options)];
  await expect(Promise.all(clients.map((client) => client.silentRefresh())))
    .resolves.toEqual(['new-access', 'new-access']);
  expect(request).toHaveBeenCalledTimes(2);
});

test('keeps the client signed in if logout fails after a fresh CSRF retry', async () => {
  const client = createCentralAuthClient(options);
  global.fetch = jest.fn()
    .mockResolvedValueOnce(response(200, { csrf_token: 'first' }))
    .mockResolvedValueOnce(response(200, { access_token: 'access' }))
    .mockResolvedValueOnce(response(200, { csrf_token: 'second' }))
    .mockResolvedValueOnce(response(403))
    .mockResolvedValueOnce(response(200, { csrf_token: 'third' }))
    .mockResolvedValueOnce(response(503));

  await client.silentRefresh();
  await expect(client.logout({ redirectToLogin: false })).rejects.toThrow('Could not sign out');
  expect(client.getAccessToken()).toBe('access');
  expect(global.fetch.mock.calls[5][1].headers['X-CSRF-Token']).toBe('third');
});

test('retries silentRefresh once on 409 conflict during concurrent cookie rotation', async () => {
  const client = createCentralAuthClient(options);
  global.fetch = jest.fn()
    .mockResolvedValueOnce(response(200, { csrf_token: 'csrf-1' }))
    .mockResolvedValueOnce(response(409, { message: 'Refresh token was just rotated. Please retry.' }))
    .mockResolvedValueOnce(response(200, { csrf_token: 'csrf-2' }))
    .mockResolvedValueOnce(response(200, { access_token: 'rotated-access' }));

  await expect(client.silentRefresh()).resolves.toBe('rotated-access');
  expect(global.fetch).toHaveBeenCalledTimes(4);
});
