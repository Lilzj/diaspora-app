/**
 * A mission, an advisory and a notice tell "not there" from "could not ask" — 20 Dec 2026.
 *
 * Each page said its item was "not available" whenever it had none to show: the server's 404 and
 * a dropped connection alike, so a member with no signal was told a mission may have been removed
 * from the directory. The held-read audit found all three (`docs/audits/held-reads-audit.md`, a
 * local file). The real hooks run against the real API client, so the status code is what decides.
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
import EmbassyDetailScreen from '../intelligence/embassy/[id]';
import NoticeScreen from '../intelligence/notice/[id]';
import VisaAdvisoryScreen from '../intelligence/visa/[id]';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads a whole screen through real hooks; it can take longer
// than the default five seconds on a cold run.
jest.setTimeout(30000);

const ID = '01a05770-33f2-7600-8000-0000000000c1';

const PAGES = [
  {
    name: 'the mission page',
    Screen: EmbassyDetailScreen,
    url: `/intelligence/embassies/${ID}`,
    gone: 'This mission is not available',
    failed: 'We could not load this mission',
    held: 'This mission will open by itself when you are back online.',
  },
  {
    name: 'the advisory page',
    Screen: VisaAdvisoryScreen,
    url: `/intelligence/visas/${ID}`,
    gone: 'This advisory is not available',
    failed: 'We could not load this advisory',
    held: 'This advisory will open by itself when you are back online.',
  },
  {
    name: 'the notice page',
    Screen: NoticeScreen,
    url: `/intelligence/notices/${ID}`,
    gone: 'This notice is not available',
    failed: 'We could not load this notice',
    held: 'This notice will open by itself when you are back online.',
  },
];

let mock: MockAdapter;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: ID });
  setOnline(true);
});

afterEach(() => {
  mock.restore();
  setOnline(true);
});

/** What the app does: the store and React Query's online manager move together. */
function setOnline(online: boolean) {
  useConnectivityStore.setState({ isOnline: online, source: online ? 'assumed' : 'observed', lastSuccessAt: null });
  onlineManager.setOnline(online);
}

function renderPage(Screen: React.ComponentType) {
  // `retryDelay: 0`: the hooks retry a failure that nothing answered once, on
  // purpose, and the test should not wait a second for it.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } });

  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <Screen />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

const asked = (url: string) => mock.history.get.filter((request) => request.url === url).length;

describe.each(PAGES)('$name', ({ Screen, url, gone, failed, held }) => {
  it('says an item the server does not have is not available, without a retry', async () => {
    mock.onGet(url).reply(404, { title: 'Not found', status: 404, detail: 'That does not exist.' });
    renderPage(Screen);

    expect(await screen.findByText(gone)).toBeTruthy();
    expect(screen.queryByText(failed)).toBeNull();
    expect(screen.queryByText('Try again')).toBeNull();
  });

  it.each([
    ['no response at all', () => mock.onGet(url).networkError()],
    ['a server failure', () => mock.onGet(url).reply(503, {})],
  ])('says it could not load the item after %s, and Try again asks again', async (_case, answer) => {
    answer();
    renderPage(Screen);

    expect(await screen.findByText(failed)).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.queryByText(gone)).toBeNull();

    const before = asked(url);
    fireEvent.press(screen.getByText('Try again'));
    await waitFor(() => expect(asked(url)).toBeGreaterThan(before));
  });

  it('while the read is held, says the app is offline, claims nothing, and asks once back online', async () => {
    mock.onGet(url).reply(404, { title: 'Not found', status: 404, detail: 'That does not exist.' });
    setOnline(false);
    renderPage(Screen);

    expect(await screen.findByText('You are offline')).toBeTruthy();
    expect(screen.getByText(held)).toBeTruthy();
    expect(screen.queryByText(gone)).toBeNull();
    expect(screen.queryByText('Try again')).toBeNull();
    expect(asked(url)).toBe(0);

    await act(async () => {
      setOnline(true);
    });

    expect(await screen.findByText(gone)).toBeTruthy();
  });
});
