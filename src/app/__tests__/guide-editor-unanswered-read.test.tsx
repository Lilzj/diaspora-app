/**
 * The guide editor tells "not available" from "could not ask" — 11 Dec 2026.
 *
 * "This guide is not available" covered every failed read: the server's 404 and
 * a dropped connection alike, so an author whose phone lost signal was told
 * their guide had gone. The reader's screen already told them apart; the editor
 * now does too. The real hook runs against the real API client, so the status
 * code is what decides.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { ThemeProvider } from '@/design-system';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import EditGuideScreen from '../guide/edit/[id]';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads the whole screen through real hooks; it can take
// longer than the default five seconds on a cold run.
jest.setTimeout(30000);

const GUIDE_ID = '01a05770-33f2-7600-8000-0000000000ab';
const GUIDE_URL = `/guides/${GUIDE_ID}`;

let mock: MockAdapter;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: GUIDE_ID });
  setOnline(true);
});

afterEach(() => {
  mock.restore();
  setOnline(true);
});

function setOnline(online: boolean) {
  useConnectivityStore.setState({ isOnline: online, source: online ? 'assumed' : 'observed', lastSuccessAt: null });
  onlineManager.setOnline(online);
}

function renderEditor() {
  // `retryDelay: 0`: the hook retries a failure that nothing answered once, on
  // purpose, and the test should not wait a second for it.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } });

  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <EditGuideScreen />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

it('says a guide the server does not have is not available, without a retry', async () => {
  mock.onGet(GUIDE_URL).reply(404, { title: 'Not found', status: 404, detail: 'That guide does not exist.' });
  renderEditor();

  expect(await screen.findByText('This guide is not available')).toBeTruthy();
  expect(screen.queryByText('Try again')).toBeNull();
  expect(screen.queryByText('We could not load this guide')).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('while the read is held, says the app is offline, claims nothing, and opens by itself', async () => {
  mock.onGet(GUIDE_URL).reply(404, { title: 'Not found', status: 404, detail: 'That guide does not exist.' });
  setOnline(false);
  renderEditor();

  expect(screen.getByText('You are offline')).toBeTruthy();
  expect(screen.queryByText('This guide is not available')).toBeNull();
  expect(screen.queryByText('Try again')).toBeNull();
  expect(mock.history.get.filter((request) => request.url === GUIDE_URL)).toHaveLength(0);

  await act(async () => {
    setOnline(true);
  });

  expect(await screen.findByText('This guide is not available')).toBeTruthy();
});

it.each([
  ['no response at all', () => mock.onGet(GUIDE_URL).networkError()],
  ['a server failure', () => mock.onGet(GUIDE_URL).reply(503, {})],
])('says it could not load the guide after %s, and Try again asks again', async (_case, answer) => {
  answer();
  renderEditor();

  expect(await screen.findByText('We could not load this guide')).toBeTruthy();
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(screen.queryByText('This guide is not available')).toBeNull();

  const asked = mock.history.get.filter((request) => request.url === GUIDE_URL).length;
  fireEvent.press(screen.getByText('Try again'));
  await waitFor(() =>
    expect(mock.history.get.filter((request) => request.url === GUIDE_URL).length).toBeGreaterThan(asked)
  );
});
