/**
 * The events list says nothing is on only when it was read — 20 Dec 2026.
 *
 * The screen holds its own reads while the app believes it is offline, so on a cold start with no
 * connection nothing was asked, and the Events tab said "No events in United Kingdom". Its "Try
 * again" re-ran the same held reads, so it did nothing. The held-read audit found it
 * (`docs/audits/held-reads-audit.md`, a local file); React Query's settings cannot reach it,
 * because this screen does not read through React Query. The real lists hook runs against the
 * real API client.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import CommunityLifeScreen from '../community-life/events';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads the whole screen; it can take longer than the default
// five seconds on a cold run.
jest.setTimeout(30000);

const EVENTS_URL = '/community-life/events';
const ORGANISATIONS_URL = '/community-life/organizations';
const NOTHING = { data: { items: [], nextCursor: null, hasMore: false, totalCount: 0 } };
const NO_EVENTS = 'No events in United Kingdom';

let mock: MockAdapter;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  // The events open on the member's country of residence when no town is chosen. `status` too:
  // a first request finding it 'unknown' starts a restore, which signs the member out.
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: 'member-1', accountState: 'DiasporaVerified', residenceCountry: 'GB' } as never,
  });
  setOnline(true);
  // Its failure is the subject, not something to print.
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  mock.restore();
  setOnline(true);
  useAuthStore.setState({ status: 'unknown', isAuthenticated: false, user: null });
  jest.mocked(console.error).mockRestore();
});

/** What the device and the API client do: the screen reads the connectivity store. */
function setOnline(online: boolean) {
  useConnectivityStore.setState({ isOnline: online, source: online ? 'assumed' : 'observed', lastSuccessAt: null });
}

function renderScreen() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <NotificationProvider>
          <CommunityLifeScreen />
        </NotificationProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const asked = () => mock.history.get.filter((request) => request.url === EVENTS_URL).length;

it('says no events are on when the list was read and is empty', async () => {
  mock.onGet(EVENTS_URL).reply(200, NOTHING);
  mock.onGet(ORGANISATIONS_URL).reply(200, NOTHING);
  renderScreen();

  expect(await screen.findByText(NO_EVENTS)).toBeTruthy();
});

it('says the events could not be loaded when the read failed, and Try again asks again', async () => {
  mock.onGet(EVENTS_URL).networkError();
  mock.onGet(ORGANISATIONS_URL).networkError();
  renderScreen();

  expect(await screen.findByText('Events could not be loaded')).toBeTruthy();
  expect(screen.queryByText(NO_EVENTS)).toBeNull();

  const before = asked();
  fireEvent.press(screen.getByText('Try again'));
  await waitFor(() => expect(asked()).toBeGreaterThan(before));
  expect(screen.queryByText(NO_EVENTS)).toBeNull();
});

it('offline from the start, says nothing was loaded, claims nothing, and Try again asks the network', async () => {
  mock.onGet(EVENTS_URL).networkError();
  mock.onGet(ORGANISATIONS_URL).networkError();
  setOnline(false);
  renderScreen();

  expect(await screen.findByText('Events could not be loaded')).toBeTruthy();
  expect(screen.getByText('You are offline.')).toBeTruthy();
  expect(screen.queryByText(NO_EVENTS)).toBeNull();
  expect(asked()).toBe(0);

  // The read is held, so a re-run would ask nothing: the button asks the network itself.
  await act(async () => {
    fireEvent.press(screen.getByText('Try again'));
  });
  await waitFor(() => expect(asked()).toBe(1));
  expect(await screen.findByText('Still offline')).toBeTruthy();
  expect(screen.queryByText(NO_EVENTS)).toBeNull();
});

it('once back online, reads the list and says what it found', async () => {
  mock.onGet(EVENTS_URL).reply(200, NOTHING);
  mock.onGet(ORGANISATIONS_URL).reply(200, NOTHING);
  setOnline(false);
  renderScreen();

  expect(await screen.findByText('Events could not be loaded')).toBeTruthy();

  await act(async () => {
    setOnline(true);
  });

  expect(await screen.findByText(NO_EVENTS)).toBeTruthy();
});
