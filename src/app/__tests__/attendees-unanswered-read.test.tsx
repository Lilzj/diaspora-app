/**
 * The guest list says who is coming only once it was read — 20 Dec 2026.
 *
 * While its read was held, because the app believed it was offline, the organiser's list said
 * "Nobody has registered for this yet. Share it and they will." under "0 people · 0 going". When
 * the read failed it said nothing at all: the hook handed the transport's own error to a view that
 * reads only the wallet's, so there were no words and no way to try again. The held-read audit
 * found both (`docs/audits/held-reads-audit.md`, a local file). The real hook runs against the
 * real API client.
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
import AttendeesScreen from '../community-life/attendees';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads the whole screen through real hooks; it can take
// longer than the default five seconds on a cold run.
jest.setTimeout(30000);

const EVENT_ID = '01a05770-33f2-7600-8000-0000000000e1';
const URL = `/community-life/events/${EVENT_ID}/attendees`;
const NOBODY = 'Nobody has registered for this yet. Share it and they will.';
const NONE_GOING = '0 people · 0 going';

let mock: MockAdapter;
let client: QueryClient;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  jest.mocked(useLocalSearchParams).mockReturnValue({ eventId: EVENT_ID });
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

function renderList() {
  // `retryDelay: 0`: the read retries a failure that nothing answered, on
  // purpose, and the test should not wait for it.
  client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } });

  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <AttendeesScreen />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

const asked = () => mock.history.get.filter((request) => request.url === URL).length;
const nobodyComing = { data: { items: [], nextCursor: null, hasMore: false, goingCount: 0 } };

it('says nobody has registered when the list was read and is empty', async () => {
  mock.onGet(URL).reply(200, nobodyComing);
  renderList();

  expect(await screen.findByText(NOBODY)).toBeTruthy();
  expect(screen.getByText(NONE_GOING)).toBeTruthy();
});

it('keeps a list it read while a refetch of it is held', async () => {
  mock.onGet(URL).reply(200, nobodyComing);
  renderList();
  expect(await screen.findByText(NOBODY)).toBeTruthy();

  setOnline(false);
  await act(async () => {
    void client.invalidateQueries();
  });

  expect(screen.getByText(NOBODY)).toBeTruthy();
  expect(screen.getByText(NONE_GOING)).toBeTruthy();
  expect(screen.queryByText('You are offline.')).toBeNull();
});

it.each([
  ['no response at all', () => mock.onGet(URL).networkError(), 'No connection.'],
  ['a server failure', () => mock.onGet(URL).reply(500, {}), 'Something went wrong on our side.'],
])('says the list could not be loaded after %s, and Try again asks again', async (_case, answer, said) => {
  answer();
  renderList();

  expect(await screen.findByText(said)).toBeTruthy();
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(screen.queryByText(NOBODY)).toBeNull();
  expect(screen.queryByText(NONE_GOING)).toBeNull();

  const before = asked();
  fireEvent.press(screen.getByText('Try again'));
  await waitFor(() => expect(asked()).toBeGreaterThan(before));
});

it('says a refused list is refused, without offering verification or a retry', async () => {
  mock.onGet(URL).reply(403, {
    title: 'Forbidden',
    status: 403,
    code: 'community-life.event.attendee-list-private',
    detail: "The organizer keeps this event's guest list private.",
  });
  renderList();

  expect(await screen.findByText('You can’t see this guest list')).toBeTruthy();
  expect(screen.queryByText('Start verification')).toBeNull();
  expect(screen.queryByText('Try again')).toBeNull();
  expect(screen.queryByText(NOBODY)).toBeNull();
});

it('while the read is held, says the app is offline, claims nothing, and asks once back online', async () => {
  mock.onGet(URL).reply(200, nobodyComing);
  setOnline(false);
  renderList();

  expect(await screen.findByText('You are offline.')).toBeTruthy();
  expect(screen.queryByText(NOBODY)).toBeNull();
  expect(screen.queryByText(NONE_GOING)).toBeNull();
  expect(asked()).toBe(0);

  await act(async () => {
    setOnline(true);
  });

  expect(await screen.findByText(NOBODY)).toBeTruthy();
});
