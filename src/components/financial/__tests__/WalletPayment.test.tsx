/**
 * Paying another member from the wallet, and the money's way back — 1 Jan 2027.
 *
 * What is checked here is that one press pays once, whatever happens to the
 * answer, and that each of the two people finds their own side of it afterwards.
 */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import * as api from '@/lib/api/financial-api';
import { describeMoney, formatMoney } from '@/lib/domain/money';
import { ConversationHub } from '@/lib/transport/conversation-hub';
import { FinancialError, FinancialErrorCodes, toFinancialError } from '@/lib/transport/financial-errors';
import { useAuthStore } from '@/store/auth';
import type { DirectPayment, DirectPaymentQuote, Money, PaymentIntent, RefundRequest } from '@/types/financial';
import { DirectPaymentPanel } from '../DirectPaymentPanel';
import { SubjectPaymentButton } from '../SubjectPayment';

jest.mock('@/lib/api/financial-api', () => ({
  ...jest.requireActual('@/lib/api/financial-api'),
  fetchCurrencies: jest.fn(),
  fetchDirectPaymentQuote: jest.fn(),
  payDirectly: jest.fn(),
  fetchDirectPayment: jest.fn(),
  giveBackPayment: jest.fn(),
  requestRefund: jest.fn(),
  withdrawRefundRequest: jest.fn(),
}));

const mockShowToast = jest.fn();
jest.mock('@/providers/notification-provider', () => ({
  useNotification: () => ({ showAlert: jest.fn(), showToast: mockShowToast }),
}));

// The first render loads the whole page through real hooks.
jest.setTimeout(60000);

const server = jest.mocked(api);

const BUYER = 'buyer-1';
const SELLER = 'seller-1';
const LISTING = 'listing-1';
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const rupees = (major: number): Money => ({
  amount: major, currency: 'MUR', minorUnits: Math.round(major * 100), exponent: 2, symbol: 'Rs',
});
const words = (major: number) => formatMoney(rupees(major));

function payment(overrides: Partial<PaymentIntent> = {}): PaymentIntent {
  return {
    paymentIntentId: 'payment-1',
    status: 'Captured',
    amount: rupees(7_500),
    captured: rupees(7_500),
    refunded: rupees(0),
    refundableRemaining: rupees(7_500),
    methodKind: 'Wallet',
    description: 'Bicycle',
    subjectType: 'MarketplaceListing',
    subjectId: LISTING,
    attemptCount: 1,
    refunds: [],
    expiresAt: '2027-01-01T12:00:00Z',
    capturedAt: '2027-01-01T10:00:00Z',
    createdAt: '2027-01-01T10:00:00Z',
    purpose: 'DirectPayment',
    payerUserId: BUYER,
    payeeUserId: SELLER,
    ...overrides,
  } as PaymentIntent;
}

function quote(overrides: Partial<DirectPaymentQuote> = {}): DirectPaymentQuote {
  return {
    subjectType: 'MarketplaceListing',
    subjectId: LISTING,
    description: 'Bicycle',
    payeeUserId: SELLER,
    price: rupees(7_500),
    balance: rupees(10_000),
    shortfall: null,
    canPay: true,
    refusalCode: null,
    refusalMessage: null,
    payment: null,
    ...overrides,
  };
}

/** The connection ended after the request went out. */
const NO_ANSWER = new FinancialError({
  kind: 'timeout',
  message: 'We did not get an answer.',
  isRetryable: false,
  isTerminal: false,
  isIndeterminate: true,
});

/** What the server answers, as axios throws it. */
function refused(status: number, code: string, detail: string) {
  return toFinancialError(
    { isAxiosError: true, response: { status, data: { code, detail, status }, headers: {} }, config: {}, message: detail },
    'mutating'
  );
}

let queryClient: QueryClient;

function show(node: React.ReactElement) {
  return render(
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>{node}</ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

function signIn(userId: string, accountState = 'DiasporaVerified') {
  useAuthStore.setState({ isAuthenticated: true, user: { userId, accountState } } as never);
}

const onMessage = jest.fn();
const onPaid = jest.fn();

function showButton(props: Partial<React.ComponentProps<typeof SubjectPaymentButton>> = {}) {
  return show(
    <SubjectPaymentButton
      subjectType="MarketplaceListing"
      subjectId={LISTING}
      subjectTitle="Bicycle"
      amount={7_500}
      currency="MUR"
      payeeName="Amara"
      onMessage={onMessage}
      onPaid={onPaid}
      {...props}
    />
  );
}

const button = (name: string | RegExp) => screen.findByRole('button', { name });

/** Found before `act`: what is waited for inside it never comes. */
const press = async (name: string | RegExp) => {
  const found = await button(name);
  await act(async () => {
    fireEvent.press(found);
  });
};

const payButton = `Pay ${words(7_500)} from your wallet`;

async function openPage() {
  await waitFor(() => expect(server.fetchDirectPaymentQuote).toHaveBeenCalled());
  await press(payButton);
  await screen.findByText('Pay from your wallet');
}

/** The button of the page, which reads the price out. */
const pressPay = () => press(`Pay, ${describeMoney(rupees(7_500))}`);

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  jest.clearAllMocks();
  Object.values(server).forEach((fn) => (jest.isMockFunction(fn) ? fn.mockReset() : undefined));
  server.fetchCurrencies.mockResolvedValue([
    { code: 'MUR', name: 'Mauritian rupee', symbol: 'Rs', exponent: 2, isActive: true },
  ] as never);
  server.fetchDirectPaymentQuote.mockResolvedValue(quote());
  signIn(BUYER);
});

afterEach(() => queryClient.clear());

describe('paying', () => {
  it('shows who gets it, the price and the balance, and pays once', async () => {
    server.payDirectly.mockResolvedValue(payment());
    showButton();
    await openPage();

    expect(screen.getAllByText('Amara', { exact: false }).length).toBeGreaterThan(0);
    expect(screen.getAllByText(words(10_000), { exact: false }).length).toBeGreaterThan(0);

    await pressPay();

    expect(await screen.findByText('Payment complete')).toBeTruthy();
    expect(server.payDirectly).toHaveBeenCalledTimes(1);
    expect(server.payDirectly).toHaveBeenCalledWith(
      expect.objectContaining({ subjectType: 'MarketplaceListing', subjectId: LISTING, amount: 7_500, currency: 'MUR' })
    );

    fireEvent.press(screen.getByRole('button', { name: 'Message Amara' }));
    expect(onMessage).toHaveBeenCalledTimes(1);
    expect(onPaid).toHaveBeenCalledTimes(1);
  });

  it('sends whoever is short to add what is missing, in the currency of the price', async () => {
    server.fetchDirectPaymentQuote.mockResolvedValue(quote({ balance: rupees(5_000), shortfall: rupees(2_500) }));
    showButton();
    await openPage();

    fireEvent.press(screen.getByRole('button', { name: `Add ${words(2_500)} to your wallet` }));

    expect(router.push).toHaveBeenCalledWith({
      pathname: '/wallet/add-money',
      params: { currency: 'MUR', amount: '2500' },
    });
    expect(server.payDirectly).not.toHaveBeenCalled();
    expect(onPaid).not.toHaveBeenCalled();
  });

  it('says what the server says when the price is another one now, and shows the new one', async () => {
    server.payDirectly.mockRejectedValue(
      refused(409, FinancialErrorCodes.DirectPaymentPriceChanged, 'The price has changed.')
    );
    showButton();
    await openPage();
    server.fetchDirectPaymentQuote.mockResolvedValue(quote({ price: rupees(8_000) }));

    await pressPay();

    expect(screen.queryByText('Payment complete')).toBeNull();
    await waitFor(() => expect(screen.getAllByText(words(8_000), { exact: false }).length).toBeGreaterThan(0));
    expect(server.payDirectly).toHaveBeenCalledTimes(1);
  });
});

describe('when the answer is lost', () => {
  it('finds the payment that was made, and does not pay again', async () => {
    server.payDirectly.mockRejectedValue(NO_ANSWER);
    showButton();
    await openPage();
    server.fetchDirectPaymentQuote.mockResolvedValue(quote({ payment: payment() }));

    await pressPay();

    expect(await screen.findByText('Payment complete')).toBeTruthy();
    expect(server.payDirectly).toHaveBeenCalledTimes(1);
  });

  it('does not take an earlier payment for the same thing for this one', async () => {
    const earlier = payment({ paymentIntentId: 'payment-0' });
    server.fetchDirectPaymentQuote.mockResolvedValue(quote({ payment: earlier }));
    server.payDirectly.mockRejectedValue(NO_ANSWER);
    showButton();
    await openPage();
    await pressPay();

    expect(await screen.findByText('Your payment did not go through.', { exact: false })).toBeTruthy();
    expect(screen.queryByText('Payment complete')).toBeNull();
  });

  it('keeps the key of the lost one for the next try, and ends it with the answer', async () => {
    server.payDirectly.mockRejectedValueOnce(NO_ANSWER).mockResolvedValue(payment());
    showButton();
    await openPage();
    await pressPay();
    await screen.findByText('Your payment did not go through.', { exact: false });
    await pressPay();
    await screen.findByText('Payment complete');

    const keys = server.payDirectly.mock.calls.map(([request]) => request.idempotencyKey);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);

    fireEvent.press(screen.getByRole('button', { name: 'Message Amara' }));
    await press(payButton);
    await pressPay();
    await waitFor(() => expect(server.payDirectly).toHaveBeenCalledTimes(3));
    expect(server.payDirectly.mock.calls[2][0].idempotencyKey).not.toBe(keys[0]);
  });

  it('says that it does not know when it cannot find out, and asks again', async () => {
    server.payDirectly.mockRejectedValue(NO_ANSWER);
    showButton();
    await openPage();
    server.fetchDirectPaymentQuote.mockRejectedValue(NO_ANSWER);
    await pressPay();

    expect(await screen.findByText('We do not know yet whether you have paid')).toBeTruthy();

    server.fetchDirectPaymentQuote.mockResolvedValue(quote({ payment: payment() }));
    await press('Check again');

    expect(await screen.findByText('Payment complete')).toBeTruthy();
    expect(server.payDirectly).toHaveBeenCalledTimes(1);
  });

  it('sends it once more, with the same key, when another request was quicker', async () => {
    server.payDirectly
      .mockRejectedValueOnce(refused(409, 'Platform.Resource.ConcurrencyConflict', 'The record was modified.'))
      .mockResolvedValue(payment());
    showButton();
    await openPage();
    await pressPay();

    expect(await screen.findByText('Payment complete')).toBeTruthy();
    const keys = server.payDirectly.mock.calls.map(([request]) => request.idempotencyKey);
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
  });
});

describe('the page of the thing', () => {
  it('shows a payment that was made, and no button for what can be paid once', async () => {
    server.fetchDirectPaymentQuote.mockResolvedValue(
      quote({ canPay: false, refusalCode: FinancialErrorCodes.DirectPaymentAlreadyPaid, payment: payment() })
    );
    showButton();

    expect(await screen.findByText(`You paid ${words(7_500)} for this`)).toBeTruthy();
    expect(screen.queryByRole('button', { name: payButton })).toBeNull();

    fireEvent.press(screen.getByRole('button', { name: 'See the payment' }));
    expect(router.push).toHaveBeenCalledWith('/wallet/payments/payment-1');
  });

  it('shows nothing of a sold thing to whoever did not buy it', async () => {
    showButton({ isOffered: false });
    await waitFor(() => expect(server.fetchDirectPaymentQuote).toHaveBeenCalled());

    expect(screen.queryByText(/Pay|paid/)).toBeNull();
  });

  it('says what is needed first to whoever is not verified', async () => {
    signIn(BUYER, 'PhoneVerified');
    showButton();

    expect(await screen.findByText('Diaspora verification is needed before you can pay.')).toBeTruthy();
    fireEvent.press(screen.getByText(payButton));
    expect(screen.queryByText('Pay from your wallet')).toBeNull();
  });
});

// ── Afterwards ───────────────────────────────────────────────────────────────

function request(overrides: Partial<RefundRequest> = {}): RefundRequest {
  return {
    refundRequestId: 'request-1',
    paymentIntentId: 'payment-1',
    status: 'Requested',
    amount: rupees(7_500),
    reason: 'NotDelivered',
    note: 'The bicycle never came.',
    requestedAt: '2027-01-01T11:00:00Z',
    ...overrides,
  };
}

function between(overrides: Partial<DirectPayment> = {}): DirectPayment {
  return {
    payment: payment(),
    otherParty: { userId: SELLER, name: 'Amara', isErased: false },
    refundRequest: null,
    ...overrides,
  };
}

describe('whoever paid', () => {
  it('asks for the money back with a reason and what happened', async () => {
    server.fetchDirectPayment.mockResolvedValue(between());
    server.requestRefund.mockResolvedValue(request());
    show(<DirectPaymentPanel payment={payment()} />);

    await press('Ask for your money back');
    fireEvent.press(screen.getByText('I did not get what I paid for'));
    await press(/^Send the request/);
    expect(server.requestRefund).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByPlaceholderText('Amara and Diaspora read this'), ' It never came. ');
    await press(/^Send the request/);

    expect(server.requestRefund).toHaveBeenCalledWith('payment-1', {
      amount: 7_500, reason: 'NotDelivered', note: 'It never came.',
    });
    expect(mockShowToast).toHaveBeenCalledWith(expect.objectContaining({ title: 'We have your request' }));
  });

  it('can take the request back while nobody has answered it, and not send a second one', async () => {
    server.fetchDirectPayment.mockResolvedValue(between({ refundRequest: request() }));
    server.withdrawRefundRequest.mockResolvedValue(request({ status: 'Withdrawn' }));
    show(<DirectPaymentPanel payment={payment()} />);

    expect(await screen.findByText(`You asked for ${words(7_500)} back`)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ask for your money back' })).toBeNull();

    await press('Take back the request');
    expect(server.withdrawRefundRequest).toHaveBeenCalledWith('request-1');
  });

  it('reads why it was turned down, and can appeal', async () => {
    server.fetchDirectPayment.mockResolvedValue(
      between({ refundRequest: request({ status: 'Rejected', decisionNote: 'The photos show that it arrived.' }) })
    );
    show(<DirectPaymentPanel payment={payment()} />);

    expect(await screen.findByText('The photos show that it arrived.')).toBeTruthy();
    await press('Appeal');
    expect(router.push).toHaveBeenCalledWith('/profile/appeals');
  });

  it('is not offered to ask while nobody knows whether they have', async () => {
    server.fetchDirectPayment.mockRejectedValue(NO_ANSWER);
    show(<DirectPaymentPanel payment={payment()} />);

    await waitFor(() => expect(screen.getByText('We did not get an answer.', { exact: false })).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Ask for your money back' })).toBeNull();
  });

  it('writes to whoever they paid', async () => {
    const open = jest.spyOn(ConversationHub, 'openOrCreateConversation').mockResolvedValue(undefined as never);
    server.fetchDirectPayment.mockResolvedValue(between());
    show(<DirectPaymentPanel payment={payment()} />);

    await press('Message Amara');
    expect(open).toHaveBeenCalledWith(
      expect.objectContaining({ recipientId: SELLER, recipientName: 'Amara', entityId: LISTING })
    );
    open.mockRestore();
  });
});

describe('whoever was paid', () => {
  const fromBuyer = { userId: BUYER, name: 'Ben', isErased: false };

  beforeEach(() => signIn(SELLER));

  it('reads what the other says, and gives back what they ask for', async () => {
    server.fetchDirectPayment.mockResolvedValue(
      between({ otherParty: fromBuyer, refundRequest: request({ amount: rupees(2_500) }) })
    );
    server.giveBackPayment.mockResolvedValue(payment({ refunded: rupees(2_500), refundableRemaining: rupees(5_000) }));
    show(<DirectPaymentPanel payment={payment()} />);

    expect(await screen.findByText(`Ben asks for ${words(2_500)} back`)).toBeTruthy();
    expect(screen.getByText(/The bicycle never came\./)).toBeTruthy();
    expect(screen.queryByText('Ask for your money back')).toBeNull();

    await press('Give the money back');
    expect(server.giveBackPayment).not.toHaveBeenCalled();
    await press(/^Give back/);

    expect(server.giveBackPayment).toHaveBeenCalledWith(
      'payment-1',
      expect.objectContaining({ amount: 2_500, note: undefined, idempotencyKey: expect.any(String) })
    );
    expect(mockShowToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: `You gave ${words(2_500)} back`, message: 'It is in the wallet of Ben.' })
    );
  });

  it('cannot give back more than is left', async () => {
    server.fetchDirectPayment.mockResolvedValue(between({ otherParty: fromBuyer }));
    show(<DirectPaymentPanel payment={payment({ refunded: rupees(7_000), refundableRemaining: rupees(500) })} />);

    await press('Give money back');
    fireEvent.changeText(screen.getByDisplayValue('500.00'), '501');

    expect(screen.getByText(`You can give back ${words(500)} at most.`)).toBeTruthy();
    await press(/^Give back/);
    expect(server.giveBackPayment).not.toHaveBeenCalled();
  });

  it('is told what to do when it is no longer in their wallet', async () => {
    server.fetchDirectPayment.mockResolvedValue(between({ otherParty: fromBuyer }));
    server.giveBackPayment.mockRejectedValue(
      refused(409, FinancialErrorCodes.InsufficientFunds, 'There is not enough in your wallet.')
    );
    show(<DirectPaymentPanel payment={payment()} />);

    await press('Give money back');
    await press(/^Give back/);

    expect(await screen.findByText(/Add money to it first, or give back a part\./)).toBeTruthy();
    expect(mockShowToast).not.toHaveBeenCalled();
  });

  it('hears that the money stays, and not what was written to the other', async () => {
    server.fetchDirectPayment.mockResolvedValue(
      between({ otherParty: fromBuyer, refundRequest: request({ status: 'Rejected', decisionNote: null }) })
    );
    show(<DirectPaymentPanel payment={payment()} />);

    expect(await screen.findByText('The money stays where it is')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Appeal' })).toBeNull();
  });

  it('has nothing to give back once all of it went back', async () => {
    server.fetchDirectPayment.mockResolvedValue(between({ otherParty: fromBuyer }));
    show(
      <DirectPaymentPanel
        payment={payment({ status: 'Refunded', refunded: rupees(7_500), refundableRemaining: rupees(0) })}
      />
    );

    await button('Message Ben');
    expect(screen.queryByText('Give money back')).toBeNull();
  });
});
