/**
 * The payment pages for the two people of one payment — 1 Jan 2027.
 *
 * They were written for what somebody pays Diaspora: "the rest is still with
 * Diaspora", and "contact support" for a refund. Between two members there is
 * somebody else who has the money, and that person reads the same page.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { formatMoney } from '@/lib/domain/money';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import type { Money, PaymentIntent, Transaction } from '@/types/financial';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  useFocusEffect: jest.fn(),
  useLocalSearchParams: jest.fn(() => ({})),
  useSegments: jest.fn(() => []),
}));

/* eslint-disable import/first */
import PaymentDetailScreen from '../wallet/payments/[id]';
import PaymentsScreen from '../wallet/payments/index';
import AddMoneyScreen from '../wallet/add-money';
import TransactionDetailScreen from '../wallet/transactions/[id]';
/* eslint-enable import/first */

// The first render loads a whole screen through real hooks.
jest.setTimeout(60000);

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const rupees = (major: number): Money => ({
  amount: major, currency: 'MUR', minorUnits: Math.round(major * 100), exponent: 2, symbol: 'Rs',
});

const PAYMENT = {
  paymentIntentId: 'payment-1',
  status: 'Captured',
  amount: rupees(7_500),
  captured: rupees(7_500),
  refunded: rupees(2_500),
  refundableRemaining: rupees(5_000),
  methodKind: 'Wallet',
  description: 'Bicycle',
  subjectType: 'MarketplaceListing',
  subjectId: 'listing-1',
  attemptCount: 1,
  refunds: [
    {
      refundId: 'refund-1', amount: rupees(2_500), reason: 'GivenBack', status: 'Succeeded', note: null,
      issuedAt: '2027-01-01T11:00:00Z', completedAt: '2027-01-01T11:00:00Z',
    },
  ],
  expiresAt: '2027-01-01T12:00:00Z',
  capturedAt: '2027-01-01T10:00:00Z',
  createdAt: '2027-01-01T10:00:00Z',
  purpose: 'DirectPayment',
  payerUserId: 'buyer',
  payeeUserId: 'seller',
} as unknown as PaymentIntent;

let server: MockAdapter;
let client: QueryClient;

beforeEach(() => {
  server = new MockAdapter(apiClient);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  jest.mocked(router.push).mockClear();
  server.onGet('/financial/payment-intents/payment-1').reply(200, { data: PAYMENT });
  server.onGet('/financial/currencies').reply(200, {
    data: [{ code: 'MUR', name: 'Mauritian rupee', symbol: 'Rs', exponent: 2, isActive: true }],
  });
});

afterEach(() => {
  client.clear();
  server.restore();
});

function open(screenNode: React.ReactElement, as: 'buyer' | 'seller', params: Record<string, string> = {}) {
  jest.mocked(useLocalSearchParams).mockReturnValue(params as never);
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: as, fullName: 'Ada Obi', role: 'Member', accountState: 'DiasporaVerified', isPhoneVerified: true },
  } as never);

  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>{screenNode}</NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

const between = (name: string, userId: string) =>
  server.onGet('/financial/direct-payments/payment-1').reply(200, {
    data: { payment: PAYMENT, otherParty: { userId, name, isErased: false }, refundRequest: null },
  });

describe('the page of a payment', () => {
  it('tells whoever paid where the money went, and that a part of it is back', async () => {
    between('Amara', 'seller');
    open(<PaymentDetailScreen />, 'buyer', { id: 'payment-1' });

    expect(await screen.findByText('A part of this payment is back in your wallet.')).toBeTruthy();
    expect(await screen.findByText('Amara')).toBeTruthy();
    expect(screen.getByText('Whoever you paid gave it back')).toBeTruthy();
    expect(screen.getByText('Ask for your money back')).toBeTruthy();
    expect(screen.queryByText(/still with Diaspora|contact support/i)).toBeNull();
  });

  it('tells whoever was paid that it was given back, and never as a gain', async () => {
    between('Ben', 'buyer');
    open(<PaymentDetailScreen />, 'seller', { id: 'payment-1' });

    expect(await screen.findByText('A part of this payment was given back.')).toBeTruthy();
    expect(await screen.findByText('Ben')).toBeTruthy();
    expect(screen.getByText('It was given back')).toBeTruthy();
    expect(screen.queryByText(new RegExp(`^\\+\\s*${formatMoney(rupees(2_500)).replace('.', '\\.')}`))).toBeNull();
    expect(screen.getByText('Give money back')).toBeTruthy();
    expect(screen.queryByText('Ask for your money back')).toBeNull();
  });
});

describe('the page of a payment to an organisation', () => {
  const TO_CLUB = { ...PAYMENT, subjectType: 'Event', subjectId: 'event-1', payeeUserId: null, payeeOrganizationId: 'club-1' };
  const other = (otherParty: object) => {
    server.onGet('/financial/payment-intents/payment-1').reply(200, { data: TO_CLUB });
    server.onGet('/financial/direct-payments/payment-1').reply(200, { data: { payment: TO_CLUB, otherParty, refundRequest: null } });
  };

  it('leads whoever paid to the organisation, which nobody can write to', async () => {
    other({ userId: null, organizationId: 'club-1', name: 'Supper Club', isErased: false });
    open(<PaymentDetailScreen />, 'buyer', { id: 'payment-1' });

    expect(await screen.findByLabelText('To, Supper Club')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'See the organisation' }));
    expect(router.push).toHaveBeenCalledWith('/community-life/org/club-1');
    expect(screen.queryByText(/^Message /)).toBeNull();
    expect(screen.getByText('Ask for your money back')).toBeTruthy();
  });

  it('lets somebody who runs it give the money back, and says from which wallet', async () => {
    other({ userId: 'buyer', organizationId: null, name: 'Ben', isErased: false });
    open(<PaymentDetailScreen />, 'seller', { id: 'payment-1' });

    fireEvent.press(await screen.findByText('Give money back'));
    expect(
      await screen.findByText('It goes from the wallet of your organisation into the wallet of Ben at once, and you cannot undo it.')
    ).toBeTruthy();
    expect(screen.queryByText('Ask for your money back')).toBeNull();
  });
});

it('lists what others paid, by who it came from', async () => {
  server.onGet('/financial/payment-intents').reply(200, { data: [] });
  server.onGet('/financial/direct-payments/received').reply(200, {
    data: [
      { payment: PAYMENT, otherParty: { userId: 'buyer', name: 'Ben', isErased: false }, refundRequest: null },
      { payment: { ...PAYMENT, paymentIntentId: 'payment-2' }, otherParty: null, refundRequest: null },
    ],
  });
  open(<PaymentsScreen />, 'seller');
  await screen.findByText('No payments yet');

  await act(async () => {
    fireEvent.press(screen.getByLabelText('Paid to you payments'));
  });

  expect(await screen.findByLabelText(/Bicycle\. From Ben\./)).toBeTruthy();
  expect(screen.getByLabelText(/Bicycle\. From Another member\./)).toBeTruthy();
  expect(screen.getAllByText('Part given back')).toHaveLength(2);
});

it('fills in what is missing for a payment, in the currency it costs', async () => {
  server.onAny().reply(503, {});
  open(<AddMoneyScreen />, 'buyer', { currency: 'MUR', amount: '2500' });

  expect(await screen.findByDisplayValue('2500')).toBeTruthy();
  expect(server.history.get.some(({ url, params }) => `${url}${JSON.stringify(params)}`.includes('MUR'))).toBe(true);
});

it('leads from a line of the history to the payment', async () => {
  const line = {
    transactionId: 'line-1',
    transactionType: 'DirectPayment',
    status: 'Completed',
    amount: rupees(7_500),
    description: 'Bicycle',
    direction: 'Credit',
    paymentIntentId: 'payment-1',
    entryCount: 1,
    occurredAt: '2027-01-01T10:00:00Z',
    completedAt: '2027-01-01T10:00:00Z',
  } as unknown as Transaction;
  server.onGet('/financial/wallets/me/transactions').reply(200, { data: [line] });
  open(<TransactionDetailScreen />, 'seller', { id: 'line-1' });

  expect((await screen.findAllByText('Paid to you')).length).toBeGreaterThan(0);
  fireEvent.press(screen.getByRole('button', { name: 'See the payment' }));
  expect(router.push).toHaveBeenCalledWith('/wallet/payments/payment-1');
});
