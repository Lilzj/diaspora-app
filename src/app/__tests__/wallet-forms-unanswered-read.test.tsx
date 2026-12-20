/**
 * Withdrawing and adding money say what the deployment can do only once it has said so — 20 Dec 2026.
 *
 * Both forms read the deployment's capability report, and adding money reads its
 * deposit limits too. While a read was held, because the app believed it was
 * offline, and after one failed, the answer was missing and read as "no":
 * "Withdrawals are not available yet", "Adding money is switched off here", "No
 * payment provider is set up". A member whose payouts worked was told they did
 * not. The held-read audit found both (`docs/audits/held-reads-audit.md`, a local
 * file), and a fourth sweep with every read failing found the claim still made.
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
import WithdrawScreen from '../wallet/withdraw';
import AddMoneyScreen from '../wallet/add-money';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads a whole screen through real hooks; it can take longer
// than the default five seconds on a cold run.
jest.setTimeout(30000);

const CAPABILITIES_URL = '/financial/capabilities';
const DEPOSIT_LIMITS_URL = '/financial/wallets/me/deposits/limits';
const DESTINATIONS_URL = '/financial/payout-destinations';

const CAPABILITIES = {
  gateways: ['stripe'],
  supportedMethods: ['Card'],
  currencies: [],
  currencyConversionEnabled: false,
  payoutsEnabled: true,
  payoutCountries: ['GB'],
  fraudAssessmentEnabled: false,
  searchProjectionEnabled: false,
};

const NOT_AVAILABLE = 'Withdrawals are not available yet';
const SWITCHED_OFF = 'Adding money is switched off here';
const NO_WAY_TO_PAY = 'No way to take a payment yet';
const NO_PROVIDER = /No payment provider is set up/;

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

function renderScreen(Screen: React.ComponentType) {
  // `retryDelay: 0`: the financial reads retry a failure that nothing answered,
  // on purpose, and the test should not wait for them.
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

describe('withdrawing', () => {
  it('says the capability report could not be loaded, offers to ask again, and never that withdrawals are off', async () => {
    mock.onGet(CAPABILITIES_URL).networkError();
    renderScreen(WithdrawScreen);

    expect(await screen.findByText('No connection.')).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.queryByText(NOT_AVAILABLE)).toBeNull();

    const before = asked(CAPABILITIES_URL);
    fireEvent.press(screen.getByText('Try again'));
    await waitFor(() => expect(asked(CAPABILITIES_URL)).toBeGreaterThan(before));
  });

  it('still says withdrawals are not available when the deployment says so', async () => {
    mock.onGet(CAPABILITIES_URL).reply(200, { data: { ...CAPABILITIES, payoutsEnabled: false, payoutCountries: [] } });
    renderScreen(WithdrawScreen);

    expect(await screen.findByText(NOT_AVAILABLE)).toBeTruthy();
    expect(screen.queryByText('No connection.')).toBeNull();
  });

  it('while the reads are held, claims neither that withdrawals are off nor that no account was added', async () => {
    mock.onGet(CAPABILITIES_URL).reply(200, { data: { ...CAPABILITIES, payoutsEnabled: false } });
    mock.onGet(DESTINATIONS_URL).reply(200, { data: [] });
    setOnline(false);
    renderScreen(WithdrawScreen);

    expect(await screen.findByText('Where should it go?')).toBeTruthy();
    expect(screen.queryByText(NOT_AVAILABLE)).toBeNull();
    expect(screen.queryByText('You have not added an account to withdraw to yet.')).toBeNull();
    expect(asked(CAPABILITIES_URL)).toBe(0);
  });
});

describe('adding money', () => {
  it.each([
    ['the capability report', () => {
      mock.onGet(CAPABILITIES_URL).networkError();
      mock.onGet(DEPOSIT_LIMITS_URL).reply(200, { data: { isEnabled: true, currency: 'GBP' } });
    }],
    ['the deposit limits', () => {
      mock.onGet(CAPABILITIES_URL).reply(200, { data: CAPABILITIES });
      mock.onGet(DEPOSIT_LIMITS_URL).networkError();
    }],
  ])('says %s could not be loaded, offers to ask again, and claims nothing about the deployment', async (_read, answer) => {
    answer();
    renderScreen(AddMoneyScreen);

    expect(await screen.findByText('No connection.')).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.queryByText(SWITCHED_OFF)).toBeNull();
    expect(screen.queryByText(NO_WAY_TO_PAY)).toBeNull();
    expect(screen.queryByText(NO_PROVIDER)).toBeNull();

    const before = asked(CAPABILITIES_URL) + asked(DEPOSIT_LIMITS_URL);
    fireEvent.press(screen.getByText('Try again'));
    await waitFor(() => expect(asked(CAPABILITIES_URL) + asked(DEPOSIT_LIMITS_URL)).toBeGreaterThan(before));
  });

  it('still says adding money is switched off when the deployment says so', async () => {
    mock.onGet(CAPABILITIES_URL).reply(200, { data: CAPABILITIES });
    mock.onGet(DEPOSIT_LIMITS_URL).reply(200, { data: { isEnabled: false, currency: 'GBP' } });
    renderScreen(AddMoneyScreen);

    expect(await screen.findByText(SWITCHED_OFF)).toBeTruthy();
    expect(screen.queryByText('No connection.')).toBeNull();
  });

  it('while the reads are held, is still checking, and says no provider is missing and nothing is off', async () => {
    mock.onGet(CAPABILITIES_URL).reply(200, { data: { ...CAPABILITIES, supportedMethods: [] } });
    mock.onGet(DEPOSIT_LIMITS_URL).reply(200, { data: { isEnabled: false, currency: 'GBP' } });
    setOnline(false);
    renderScreen(AddMoneyScreen);

    expect(await screen.findByText('Checking which payment methods are available…')).toBeTruthy();
    expect(screen.queryByText(SWITCHED_OFF)).toBeNull();
    expect(screen.queryByText(NO_PROVIDER)).toBeNull();
    expect(screen.queryByLabelText(/switched off|No payment method is connected/)).toBeNull();
    expect(asked(CAPABILITIES_URL)).toBe(0);
  });
});
