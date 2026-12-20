/**
 * The analytics gate is drawn from answers only — 20 Dec 2026.
 *
 * Whether advanced analytics is the member's comes from their subscription, and
 * what would unlock it from the plans. With either unread the decision had
 * nothing to go on, and the locked card said "Advanced analytics is not available
 * on any plan at the moment." and "You are on the free plan" on every visit until
 * they arrived, and for as long as a read was held or had failed. The counts of
 * the member's promotions said 0, 0 and 0 the same way
 * (`docs/audits/held-reads-audit.md`, a local file).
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
import { PricingProvider } from '@/providers/pricing-provider';
import { useAuthStore } from '@/store/auth';
import AnalyticsScreen from '../monetization/analytics';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads the whole screen through real hooks; it can take
// longer than the default five seconds on a cold run.
jest.setTimeout(30000);

const SUBSCRIPTION_URL = '/financial/subscriptions/me';
const PLANS_URL = '/financial/subscriptions/plans';
const PLACEMENTS_URL = '/financial/placements/me';

const PREMIUM = {
  planId: 'plan-premium',
  code: 'premium',
  name: 'Premium',
  description: 'More listings, richer analytics.',
  tier: 'Premium',
  interval: 'Monthly',
  price: { minorUnits: 799, currency: 'GBP', exponent: 2, amount: 7.99, symbol: '£' },
  isFree: false,
  trialDays: 0,
  audienceType: 'Member',
  countryCode: null,
  entitlements: [{ key: 'analytics.advanced', value: null }],
  sortOrder: 20,
};

const ON_NO_PLAN = 'Advanced analytics is not available on any plan at the moment.';
const FREE_PLAN = 'the free plan';
const COULD_NOT_CHECK = 'We could not check your plan';
const never = () => new Promise<never>(() => undefined);

let mock: MockAdapter;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  setOnline(true);
  // `status` as well: an unknown status starts the keystore restore on the first
  // request, which finds no session and signs the member out mid-test.
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: 'member-1', accountState: 'DiasporaVerified' } as never,
  });
});

afterEach(() => {
  mock.restore();
  setOnline(true);
});

function setOnline(online: boolean) {
  useConnectivityStore.setState({ isOnline: online, source: online ? 'assumed' : 'observed', lastSuccessAt: null });
  onlineManager.setOnline(online);
}

function renderAnalytics() {
  // `retryDelay: 0`: these hooks retry a read nothing answered, on purpose, and
  // the test should not wait for it.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } });

  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <PricingProvider>
            <AnalyticsScreen />
          </PricingProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

/** Neither claim the locked card makes without an answer. */
function expectNoPlanClaim() {
  expect(screen.queryByText(ON_NO_PLAN)).toBeNull();
  expect(screen.queryByText(FREE_PLAN)).toBeNull();
}

it('checks, and claims nothing, while the subscription and the plans are being read', async () => {
  mock.onGet(SUBSCRIPTION_URL).reply(never);
  mock.onGet(PLANS_URL).reply(never);
  mock.onGet(PLACEMENTS_URL).reply(never);
  renderAnalytics();

  await waitFor(() => expect(mock.history.get.some((request) => request.url === SUBSCRIPTION_URL)).toBe(true));
  expect(screen.getByLabelText('Checking your plan')).toBeTruthy();
  expectNoPlanClaim();
  expect(screen.getByLabelText('Loading your promotions')).toBeTruthy();
  expect(screen.queryByText('Running')).toBeNull();
});

it('says it could not check when the subscription read fails, offers Try again, then draws the answer', async () => {
  mock.onGet(SUBSCRIPTION_URL).networkError();
  mock.onGet(PLANS_URL).reply(200, { data: [PREMIUM] });
  mock.onGet(PLACEMENTS_URL).reply(200, { data: [] });
  renderAnalytics();

  expect(await screen.findByText(COULD_NOT_CHECK)).toBeTruthy();
  expectNoPlanClaim();

  // The member is on the free plan: an answer, so the locked card says so.
  mock.onGet(SUBSCRIPTION_URL).reply(200, { data: null });
  fireEvent.press(screen.getByText('Try again'));

  expect(await screen.findByText(FREE_PLAN)).toBeTruthy();
  expect(screen.getByText('Premium')).toBeTruthy();
  expect(screen.queryByText(COULD_NOT_CHECK)).toBeNull();
});

it('says it could not check when the plans read fails, and never says no plan has it', async () => {
  mock.onGet(SUBSCRIPTION_URL).reply(200, { data: null });
  mock.onGet(PLANS_URL).networkError();
  mock.onGet(PLACEMENTS_URL).reply(200, { data: [] });
  renderAnalytics();

  expect(await screen.findByText(COULD_NOT_CHECK)).toBeTruthy();
  expectNoPlanClaim();
});

it('says no plan has it when the plans were read and none does', async () => {
  mock.onGet(SUBSCRIPTION_URL).reply(200, { data: null });
  mock.onGet(PLANS_URL).reply(200, { data: [] });
  mock.onGet(PLACEMENTS_URL).reply(200, { data: [] });
  renderAnalytics();

  expect((await screen.findAllByText(ON_NO_PLAN)).length).toBeGreaterThan(0);
  expect(screen.getByText(FREE_PLAN)).toBeTruthy();
  expect(screen.queryByText(COULD_NOT_CHECK)).toBeNull();
});

it('says the promotions could not be loaded rather than counting none', async () => {
  mock.onGet(SUBSCRIPTION_URL).reply(200, { data: null });
  mock.onGet(PLANS_URL).reply(200, { data: [PREMIUM] });
  mock.onGet(PLACEMENTS_URL).networkError();
  renderAnalytics();

  expect(await screen.findByText('We could not load your promotions')).toBeTruthy();
  expect(screen.queryByText('Running')).toBeNull();

  mock.onGet(PLACEMENTS_URL).reply(200, { data: [] });
  fireEvent.press(screen.getByText('Try again'));

  expect(await screen.findByText('Running')).toBeTruthy();
});
