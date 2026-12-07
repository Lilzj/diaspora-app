/**
 * The payment screen says why it has no payment to show — 7 Dec 2026.
 *
 * Two reads end with no payment and no error. React Query holds the read while
 * the app believes it is offline: not loading, not failed, no data. And it never
 * sends the read for a member whose account may not read payments. The screen
 * took either for a failure and passed `error!` — null — to `FinancialErrorView`,
 * which reads `error.kind`, so it threw. The held-read audit of every screen
 * found it (`docs/audits/held-reads-audit.md`, a local file).
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { MOCK_PAYMENTS } from '@/mocks/financial-data';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import type { AccountState } from '@/types/trust';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  useFocusEffect: jest.fn(),
  useLocalSearchParams: jest.fn(() => ({ id: 'pi-settled-0004' })),
  useSegments: jest.fn(() => []),
}));

// eslint-disable-next-line import/first
import PaymentDetailScreen from '../wallet/payments/[id]';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const SETTLED = MOCK_PAYMENTS.find((payment) => payment.paymentIntentId === 'pi-settled-0004')!;

let mock: MockAdapter;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  mock.onGet('/financial/payment-intents/pi-settled-0004').reply(200, { data: SETTLED });
  signIn('DiasporaVerified');
  setOnline(true);
});

afterEach(() => {
  mock.restore();
  setOnline(true);
});

function signIn(accountState: AccountState) {
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: 'member', fullName: 'Ada Obi', role: 'Member', accountState, isPhoneVerified: true },
  } as never);
}

/** What the app does: the store and React Query's online manager move together. */
function setOnline(online: boolean) {
  useConnectivityStore.setState({ isOnline: online, source: online ? 'assumed' : 'observed', lastSuccessAt: null });
  onlineManager.setOnline(online);
}

function renderScreen() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });

  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <PaymentDetailScreen />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

describe('while the payment read is held', () => {
  it('says the app is offline, instead of throwing', () => {
    setOnline(false);
    renderScreen();

    expect(screen.getByText('You are offline.')).toBeTruthy();
    expect(screen.getByText('This payment will open by itself when you are back online.')).toBeTruthy();
    expect(mock.history.get).toHaveLength(0);
  });

  it('shows the payment once the app is back online', async () => {
    setOnline(false);
    renderScreen();
    expect(mock.history.get).toHaveLength(0);

    await act(async () => {
      setOnline(true);
    });

    // Read again once settled: a settled payment invalidates what money moved.
    expect(await screen.findByText(SETTLED.description)).toBeTruthy();
    expect(screen.queryByText('You are offline.')).toBeNull();
    expect(mock.history.get.length).toBeGreaterThan(0);
  });
});

describe('for a member whose account may not read payments', () => {
  it('says why, instead of throwing', () => {
    signIn('PhoneVerified');
    renderScreen();

    expect(screen.getByText('Finish setting up your account to see this.')).toBeTruthy();
    expect(mock.history.get).toHaveLength(0);
  });
});

it('shows a payment it could read', async () => {
  renderScreen();

  expect(await screen.findByText(SETTLED.description)).toBeTruthy();
});
