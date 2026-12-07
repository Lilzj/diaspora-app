// ─────────────────────────────────────────────────────────────────────────────
// A cancelled request is not a lost connection — 7 Dec 2026
//
// On a device, a services total tapped on the map opened the area screen on
// "Not found", and the screen's two reads were not sent for 2 min 44 s while
// the network was up. Leaving the map had cancelled two of its reads in flight
// (the server logged 499); `apiClient`'s response interceptor counted each as
// "no response", marked the app offline, and React Query, which follows the
// connectivity store through `bindQueryOnlineManager`, held every new read until
// some other request happened to be answered.
//
// Pinned here:
//   * a cancellation, before it is sent or in flight, changes nothing, whether
//     the app was online or offline;
//   * a request that got no answer, or timed out, still marks the app offline,
//     and an answered one, even a 500, still marks it online;
//   * through React Query: after a cancellation a new read goes out at once,
//     where after a real failure it is held until a request is answered.
// ─────────────────────────────────────────────────────────────────────────────

import axios, { type AxiosError } from 'axios';
import MockAdapter from 'axios-mock-adapter';
import { QueryClient, QueryObserver, onlineManager } from '@tanstack/react-query';
import { apiClient } from '@/lib/transport/apiClient';
import { bindQueryOnlineManager, useConnectivityStore } from '@/lib/platform/connectivity';

const ONLINE = { isOnline: true, source: 'assumed', lastSuccessAt: null } as const;
const OFFLINE = { isOnline: false, source: 'observed', lastSuccessAt: null } as const;

const AREA = { displayName: 'Within 2 km of this point' };

/** Retries `check` until it passes, for state that settles a few ticks later. */
async function eventually(check: () => void, withinMs = 1000): Promise<void> {
  const started = Date.now();
  for (;;) {
    try {
      check();
      return;
    } catch (error) {
      if (Date.now() - started > withinMs) throw error;
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  }
}

function cancelledSignal(): AbortSignal {
  const controller = new AbortController();
  controller.abort();
  return controller.signal;
}

describe('a cancelled request is not a lost connection', () => {
  let mock: MockAdapter;

  beforeEach(() => {
    mock = new MockAdapter(apiClient);
    mock.onGet('/location/nearby').reply(200, { data: [] });
  });

  afterEach(() => {
    mock.restore();
    useConnectivityStore.setState({ ...ONLINE });
  });

  it('leaves an online app online when a request is cancelled before it is sent', async () => {
    useConnectivityStore.setState({ ...ONLINE });

    await expect(apiClient.get('/location/nearby', { signal: cancelledSignal() })).rejects.toMatchObject({
      code: 'ERR_CANCELED',
    });

    expect(mock.history.get).toHaveLength(0);
    expect(useConnectivityStore.getState()).toMatchObject(ONLINE);
  });

  it('leaves an online app online when a request is cancelled in flight, as leaving the map did', async () => {
    useConnectivityStore.setState({ ...ONLINE });
    mock
      .onGet('/location/map/clusters')
      .reply(() => new Promise((resolve) => setTimeout(() => resolve([200, { data: [] }]), 200)));
    const controller = new AbortController();

    const request = apiClient.get('/location/map/clusters', { signal: controller.signal });
    await eventually(() => expect(mock.history.get).toHaveLength(1));
    controller.abort();

    await expect(request).rejects.toMatchObject({ code: 'ERR_CANCELED' });
    expect(useConnectivityStore.getState()).toMatchObject(ONLINE);
  });

  it('leaves an offline app offline: a cancellation is no evidence of a connection either', async () => {
    useConnectivityStore.setState({ ...OFFLINE });

    await expect(apiClient.get('/location/nearby', { signal: cancelledSignal() })).rejects.toMatchObject({
      code: 'ERR_CANCELED',
    });

    expect(useConnectivityStore.getState()).toMatchObject(OFFLINE);
  });

  it('still marks the app offline when a request gets no answer', async () => {
    mock.onGet('/communities').networkError();
    useConnectivityStore.setState({ ...ONLINE });

    const failure = (await apiClient.get('/communities').catch((error: unknown) => error)) as AxiosError;

    expect(axios.isCancel(failure)).toBe(false);
    expect(failure.response).toBeUndefined();
    expect(useConnectivityStore.getState()).toMatchObject({ isOnline: false, source: 'observed' });
  });

  it('still marks the app offline when a request times out', async () => {
    mock.onGet('/notifications/unread-count').timeout();
    useConnectivityStore.setState({ ...ONLINE });

    const failure = (await apiClient.get('/notifications/unread-count').catch((error: unknown) => error)) as AxiosError;

    expect(axios.isCancel(failure)).toBe(false);
    expect(failure.code).toBe('ECONNABORTED');
    expect(useConnectivityStore.getState()).toMatchObject({ isOnline: false, source: 'observed' });
  });

  it('still marks the app online when a request is answered, even with a 500', async () => {
    mock.onGet('/communities').reply(500, {});
    useConnectivityStore.setState({ ...OFFLINE });

    await expect(apiClient.get('/communities')).rejects.toMatchObject({ response: { status: 500 } });

    expect(useConnectivityStore.getState()).toMatchObject({ isOnline: true, source: 'observed' });
  });
});

describe('what React Query does next', () => {
  let mock: MockAdapter;
  let client: QueryClient;

  beforeEach(() => {
    mock = new MockAdapter(apiClient);
    mock.onGet('/geo/area').reply(200, { data: AREA });
    mock.onGet('/location/nearby').networkError();
    mock.onGet('/communities').reply(500, {});
    useConnectivityStore.setState({ ...ONLINE });
    bindQueryOnlineManager();
    client = new QueryClient({ defaultOptions: { queries: { retry: 0 } } });
    // QueryClientProvider does this in the app. It is what subscribes the cache to
    // onlineManager, so without it a held read is never sent again.
    client.mount();
  });

  afterEach(() => {
    client.unmount();
    client.clear();
    mock.restore();
    useConnectivityStore.setState({ ...ONLINE });
  });

  function readTheArea(key: string) {
    const queryFn = jest.fn(() => apiClient.get('/geo/area').then((response) => response.data.data));
    const observer = new QueryObserver(client, { queryKey: ['area', key], queryFn });
    const unsubscribe = observer.subscribe(() => undefined);
    return { queryFn, observer, unsubscribe };
  }

  it('sends a new read at once after a cancellation', async () => {
    await expect(apiClient.get('/location/nearby', { signal: cancelledSignal() })).rejects.toMatchObject({
      code: 'ERR_CANCELED',
    });
    expect(onlineManager.isOnline()).toBe(true);

    const area = readTheArea('after a cancellation');

    await eventually(() => expect(area.observer.getCurrentResult().data).toEqual(AREA));
    expect(area.queryFn).toHaveBeenCalledTimes(1);
    area.unsubscribe();
  });

  it('holds a new read after a request got no answer, and sends it once a request is answered', async () => {
    await expect(apiClient.get('/location/nearby')).rejects.toBeDefined();
    expect(onlineManager.isOnline()).toBe(false);

    const area = readTheArea('after a failure');
    await new Promise((resolve) => setTimeout(resolve, 20));

    // The state the area screen drew as "Not found": not loading, not failed, no data.
    expect(area.observer.getCurrentResult()).toMatchObject({
      isPaused: true,
      isLoading: false,
      isError: false,
      data: undefined,
    });
    expect(area.queryFn).not.toHaveBeenCalled();

    await expect(apiClient.get('/communities')).rejects.toMatchObject({ response: { status: 500 } });

    await eventually(() => expect(area.observer.getCurrentResult().data).toEqual(AREA));
    expect(area.queryFn).toHaveBeenCalledTimes(1);
    area.unsubscribe();
  });
});
