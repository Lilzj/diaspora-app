/**
 * While the app believes it is offline, it asks the API whether it can be reached,
 * and the first answer brings it back online (20 Dec 2026).
 *
 * On the emulator the offline bar stayed for three minutes on validated Wi-Fi:
 * the device listener had last reported the network before Android validated it,
 * and every screen opened had something cached, so nothing read. `fetch` stands
 * in for the network; the timers and the connectivity store are the app's.
 */
import { startReachabilityProbe, useConnectivityStore } from '@/lib/platform/connectivity';
import { LIVENESS_URL, PROBE_TIMEOUT_MS, askTheApi } from '@/lib/transport/reachability';

const realFetch = global.fetch;
let fetchMock: jest.Mock;
let stop: (() => void) | undefined;

function setOffline() {
  useConnectivityStore.setState({ isOnline: false, source: 'observed', lastSuccessAt: null });
}

const answered = (status: number) => Promise.resolve({ status, ok: status < 400 } as Response);
const noAnswer = () => Promise.reject(new TypeError('Network request failed'));

beforeEach(() => {
  jest.useFakeTimers();
  fetchMock = jest.fn();
  global.fetch = fetchMock;
  useConnectivityStore.setState({ isOnline: true, source: 'assumed', lastSuccessAt: null });
});

afterEach(() => {
  stop?.();
  stop = undefined;
  global.fetch = realFetch;
  jest.useRealTimers();
});

it("asks the API's liveness check, outside the versioned routes", () => {
  expect(LIVENESS_URL).toMatch(/^https?:\/\/[^/]+\/health\/live$/);
});

it('sends nothing while the app is online', async () => {
  stop = startReachabilityProbe(askTheApi);

  await jest.advanceTimersByTimeAsync(60_000);

  expect(fetchMock).not.toHaveBeenCalled();
});

it('while offline, asks every 15 s, and the first answer brings the app back online', async () => {
  fetchMock.mockImplementationOnce(noAnswer).mockImplementation(() => answered(200));
  setOffline();
  stop = startReachabilityProbe(askTheApi);

  await jest.advanceTimersByTimeAsync(15_000);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls[0][0]).toBe(LIVENESS_URL);
  expect(useConnectivityStore.getState().isOnline).toBe(false);

  await jest.advanceTimersByTimeAsync(15_000);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(useConnectivityStore.getState()).toMatchObject({ isOnline: true, source: 'observed' });

  // Online again: no more asking.
  await jest.advanceTimersByTimeAsync(60_000);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it('counts an error status as an answer: the API was reached', async () => {
  fetchMock.mockImplementation(() => answered(503));
  setOffline();
  stop = startReachabilityProbe(askTheApi);

  await jest.advanceTimersByTimeAsync(15_000);

  expect(useConnectivityStore.getState().isOnline).toBe(true);
});

it('gives up on a request that never answers, and asks again', async () => {
  // A captive portal: the request is accepted and nothing comes back.
  fetchMock.mockImplementation(
    (_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted'))))
  );
  setOffline();
  stop = startReachabilityProbe(askTheApi);

  await jest.advanceTimersByTimeAsync(15_000 + PROBE_TIMEOUT_MS);

  expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
  expect(useConnectivityStore.getState().isOnline).toBe(false);
  await jest.advanceTimersByTimeAsync(15_000);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it('starts asking when the app goes offline, and stops when torn down', async () => {
  fetchMock.mockImplementation(noAnswer);
  stop = startReachabilityProbe(askTheApi);

  setOffline();
  await jest.advanceTimersByTimeAsync(30_000);
  expect(fetchMock).toHaveBeenCalledTimes(2);

  stop();
  stop = undefined;
  await jest.advanceTimersByTimeAsync(60_000);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
