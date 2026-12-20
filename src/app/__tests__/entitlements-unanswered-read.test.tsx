/**
 * "What you get" names the member's plan only once the plan has been read — 20 Dec 2026.
 *
 * The screen composes the member's subscription and the plan catalogue. While
 * either read was held, because the app believed it was offline, and after one
 * failed, the missing answer read as the free plan: "On the free plan.", the free
 * plan's basics, and six features "not available on any plan at the moment". The
 * held-read audit found it (`docs/audits/held-reads-audit.md`, a local file), and a
 * fourth sweep with every read failing found the claim still made.
 *
 * The real hooks run against the real API client.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import EntitlementsScreen from '../monetization/entitlements';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads a whole screen through real hooks; it can take longer
// than the default five seconds on a cold run.
jest.setTimeout(30000);

const SUBSCRIPTION_URL = '/financial/subscriptions/me';
const PLANS_URL = '/financial/subscriptions/plans';
const SNAPSHOT_URL = '/financial/entitlements/me';

const PLUS = {
  subscriptionId: 'subscription-1',
  planCode: 'plus',
  tier: 'Plus',
  status: 'Active',
  interval: 'Monthly',
  grantsAccess: true,
  entitlements: [{ key: 'listings.concurrent', value: '15' }],
  currentPeriodStart: '2026-12-01T00:00:00Z',
  currentPeriodEnd: '2027-01-01T00:00:00Z',
  cancelAtPeriodEnd: false,
  renewalCount: 0,
};

const FREE_PLAN = 'On the free plan.';
const ON_NO_PLAN = /not available on any plan/i;

let mock: MockAdapter;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  // `status` too: a first request finding it 'unknown' starts a restore, which
  // finds no stored session and signs the member out.
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: 'member-1', accountState: 'DiasporaVerified', residenceCountry: 'GB' } as never,
  });
  setOnline(true);
});

afterEach(() => {
  mock.restore();
  setOnline(true);
  useAuthStore.setState({ status: 'unknown', isAuthenticated: false, user: null });
});

/** What the app does: the store and React Query's online manager move together. */
function setOnline(online: boolean) {
  useConnectivityStore.setState({ isOnline: online, source: online ? 'assumed' : 'observed', lastSuccessAt: null });
  onlineManager.setOnline(online);
}

function renderScreen() {
  // `retryDelay: 0`: the financial reads retry a failure that nothing answered,
  // on purpose, and the test should not wait for them.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } });

  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <EntitlementsScreen />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

const asked = (url: string) => mock.history.get.filter((request) => request.url === url).length;

it.each([
  ['the subscription', () => {
    mock.onGet(SUBSCRIPTION_URL).networkError();
    mock.onGet(PLANS_URL).reply(200, { data: [] });
  }],
  ['the plan catalogue', () => {
    mock.onGet(SUBSCRIPTION_URL).reply(200, { data: PLUS });
    mock.onGet(PLANS_URL).networkError();
  }],
])('when %s could not be read, says so, offers to ask again, and names no plan', async (_read, answer) => {
  answer();
  renderScreen();

  expect(await screen.findByText('No connection.')).toBeTruthy();
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(screen.queryByText(FREE_PLAN)).toBeNull();
  expect(screen.queryByText('On your plus plan.')).toBeNull();
  expect(screen.queryByText(ON_NO_PLAN)).toBeNull();

  const before = asked(SUBSCRIPTION_URL) + asked(PLANS_URL);
  fireEvent.press(screen.getByText('Try again'));
  await waitFor(() => expect(asked(SUBSCRIPTION_URL) + asked(PLANS_URL)).toBeGreaterThan(before));
});

it('still says the free plan when the server says the member has no subscription', async () => {
  mock.onGet(SUBSCRIPTION_URL).reply(200, { data: null });
  mock.onGet(PLANS_URL).reply(200, { data: [] });
  renderScreen();

  expect(await screen.findByText(FREE_PLAN)).toBeTruthy();
  expect(screen.queryByText('No connection.')).toBeNull();
});

it('while the reads are held, is still loading, and names no plan', async () => {
  mock.onGet(SUBSCRIPTION_URL).reply(200, { data: null });
  mock.onGet(PLANS_URL).reply(200, { data: [] });
  setOnline(false);
  renderScreen();

  expect(await screen.findByLabelText('Loading what your plan includes.')).toBeTruthy();
  expect(screen.queryByText(FREE_PLAN)).toBeNull();
  expect(screen.queryByText(ON_NO_PLAN)).toBeNull();
  expect(asked(SUBSCRIPTION_URL)).toBe(0);
});

it('when the usage figures could not be read, says so rather than that nobody reported any', async () => {
  mock.onGet(SUBSCRIPTION_URL).reply(200, { data: PLUS });
  mock.onGet(PLANS_URL).reply(200, { data: [] });
  mock.onGet(SNAPSHOT_URL).networkError();
  renderScreen();

  expect(await screen.findByText(/How much of each you have used could not be loaded/)).toBeTruthy();
  expect(screen.getByText('On your plus plan.')).toBeTruthy();
  expect(screen.queryByText(/nobody has reported against them/)).toBeNull();
});
