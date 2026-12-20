/**
 * A promotion and a transaction are "not found" only when the list was read without them — 20 Dec 2026.
 *
 * Neither has a route of its own: each page looks its item up in the member's list. When that
 * list failed, or was held while the app believed it was offline, the page said "We could not find
 * that promotion" or "We could not find that transaction", as if the list had been read without
 * it. The transaction's statement entries had the same fault one level down: a statement that
 * failed to load was "further back than this screen loads". The held-read audit found both pages
 * (`docs/audits/held-reads-audit.md`, a local file). The real hooks run against the real API client.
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
import { useAuthStore } from '@/store/auth';
import PlacementDetailScreen from '../wallet/placements/[id]';
import TransactionDetailScreen from '../wallet/transactions/[id]';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads a whole screen through real hooks; it can take longer
// than the default five seconds on a cold run.
jest.setTimeout(30000);

const PLACEMENTS_URL = '/financial/placements/me';
const TRANSACTIONS_URL = '/financial/wallets/me/transactions';
const WALLETS_URL = '/financial/wallets/me';
const LEDGER_URL = '/financial/wallets/wallet-1/ledger';

const PLACEMENT_ID = '01a05770-33f2-7600-8000-0000000000d1';
const TRANSACTION_ID = '01a05770-33f2-7600-8000-0000000000d2';

const money = (minorUnits: number) => ({ amount: minorUnits / 100, currency: 'GBP', minorUnits, exponent: 2, symbol: '£' });

const TRANSACTION = {
  transactionId: TRANSACTION_ID,
  transactionType: 'Purchase',
  status: 'Completed',
  amount: money(1250),
  description: 'A week at the top of the list',
  reason: 'Bought with your card',
  entryCount: 2,
  occurredAt: '2026-12-01T10:00:00Z',
  completedAt: '2026-12-01T10:00:05Z',
};

const WALLET = {
  walletId: 'wallet-1',
  accountId: 'account-1',
  walletType: 'Primary',
  ownerType: 'User',
  status: 'Active',
  currency: 'GBP',
  available: money(0),
  pending: money(0),
  reserved: money(0),
  lifetimeCredits: money(0),
  lifetimeDebits: money(0),
  entryCount: 0,
};

const FURTHER_BACK = 'The statement entries for this transaction are further back than this screen loads.';

let mock: MockAdapter;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  // `status` too: a first request finding it 'unknown' starts a restore, which finds no stored
  // session and signs the member out.
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: 'member-1', accountState: 'DiasporaVerified' } as never,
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

function renderPage(Screen: React.ComponentType) {
  // `retryDelay: 0`: the wallet's reads retry a failure that nothing answered,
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

const PAGES = [
  {
    name: 'the promotion page',
    Screen: PlacementDetailScreen,
    id: PLACEMENT_ID,
    url: PLACEMENTS_URL,
    notFound: 'We could not find that promotion.',
    held: 'This promotion will open by itself when you are back online.',
    // Below what `useMyPlacements` sends for: purchases are read from Limited up.
    refusedAs: 'PhoneVerified',
  },
  {
    name: 'the transaction page',
    Screen: TransactionDetailScreen,
    id: TRANSACTION_ID,
    url: TRANSACTIONS_URL,
    notFound: 'We could not find that transaction.',
    held: 'This transaction will open by itself when you are back online.',
    // Below what `useTransactions` sends for: the wallet is read from Onboarding up.
    refusedAs: null,
  },
];

describe.each(PAGES)('$name', ({ Screen, id, url, notFound, held, refusedAs }) => {
  beforeEach(() => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ id });
  });

  it('says it could not find the item when the list was read without it', async () => {
    mock.onGet(url).reply(200, { data: [] });
    renderPage(Screen);

    expect(await screen.findByText(notFound)).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
  });

  it.each([
    ['no response at all', () => mock.onGet(url).networkError(), 'No connection.'],
    ['a server failure', () => mock.onGet(url).reply(500, {}), 'Something went wrong on our side.'],
  ])('says the list could not be loaded after %s, and Try again asks again', async (_case, answer, said) => {
    answer();
    renderPage(Screen);

    expect(await screen.findByText(said)).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.queryByText(notFound)).toBeNull();

    const before = asked(url);
    fireEvent.press(screen.getByText('Try again'));
    await waitFor(() => expect(asked(url)).toBeGreaterThan(before));
  });

  it('while the list read is held, says the app is offline, claims nothing, and asks once back online', async () => {
    mock.onGet(url).reply(200, { data: [] });
    setOnline(false);
    renderPage(Screen);

    expect(await screen.findByText('You are offline.')).toBeTruthy();
    expect(screen.getByText(held)).toBeTruthy();
    expect(screen.queryByText(notFound)).toBeNull();
    expect(asked(url)).toBe(0);

    await act(async () => {
      setOnline(true);
    });

    expect(await screen.findByText(notFound)).toBeTruthy();
  });

  it('for an account the list is not read for, says why, and claims nothing', async () => {
    mock.onGet(url).reply(200, { data: [] });
    useAuthStore.setState({ user: { userId: 'member-1', accountState: refusedAs } as never });
    renderPage(Screen);

    expect(await screen.findByText('Finish setting up your account')).toBeTruthy();
    expect(screen.queryByText(notFound)).toBeNull();
    expect(asked(url)).toBe(0);
  });
});

describe("the transaction's statement entries", () => {
  beforeEach(() => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ id: TRANSACTION_ID });
    mock.onGet(TRANSACTIONS_URL).reply(200, { data: [TRANSACTION] });
    mock.onGet(WALLETS_URL).reply(200, { data: [WALLET] });
  });

  it('are further back than the screen loads only once the statement was read without them', async () => {
    mock.onGet(LEDGER_URL).reply(200, { data: { walletId: 'wallet-1', entries: [], nextCursor: null, hasMore: false } });
    renderPage(TransactionDetailScreen);

    expect(await screen.findByText(FURTHER_BACK)).toBeTruthy();
  });

  it('say the statement could not be loaded when it failed, and Try again asks again', async () => {
    mock.onGet(LEDGER_URL).networkError();
    renderPage(TransactionDetailScreen);

    // The transaction itself was read, so it is on screen.
    expect(await screen.findByText('A week at the top of the list')).toBeTruthy();
    expect(await screen.findByText('No connection.')).toBeTruthy();
    expect(screen.queryByText(FURTHER_BACK)).toBeNull();

    const before = asked(LEDGER_URL);
    fireEvent.press(screen.getByText('Try again'));
    await waitFor(() => expect(asked(LEDGER_URL)).toBeGreaterThan(before));
    expect(screen.queryByText(FURTHER_BACK)).toBeNull();
  });
});
