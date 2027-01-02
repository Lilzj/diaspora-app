/**
 * Taking money out, and changing where it goes, ask for the code the server wants — 2 Jan 2027.
 *
 * Since 10 Nov 2026 the server has refused both until a code it texts to the phone is confirmed. The
 * app never asked for one. Every withdrawal ended in "This action is not available on your account",
 * with a button that started a verification the member had already been through.
 *
 * The real pages and hooks run against the real API client.
 */
import React from 'react';
import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { clearIdempotencyKeys } from '@/lib/domain/idempotency';
import { useStepUp } from '@/hooks/financial';
import { apiClient } from '@/lib/transport/apiClient';
import { stepUpScopeOf, toFinancialError } from '@/lib/transport/financial-errors';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import WithdrawScreen from '../wallet/withdraw';
import PayoutAccountsScreen from '../wallet/payout-accounts';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first one loads two whole pages.
jest.setTimeout(60000);

const ASK = '/auth/step-up';
const CONFIRM = '/auth/step-up/verify';
const WITHDRAW = '/financial/wallets/me/withdrawals';
const DESTINATIONS = '/financial/payout-destinations';
const IDENTITY = '/financial/payout-destinations/identity';
const ONBOARDING = '/financial/payout-destinations/onboarding';
const REFRESH = '/financial/payout-destinations/account-1/refresh';

type Answer = [status: number, body?: unknown] | 'nothing';

const gbp = (minorUnits: number) => ({ minorUnits, currency: 'GBP', exponent: 2 });
const refusal = (stepUpScope: string) => ({ status: 403, code: 'Identity.StepUp.Required', stepUpScope });
const problem = (status: number, code: string): Answer => [status, { status, code, detail: 'For an operator.' }];
const wantsACode = (scope: string): Answer => [403, refusal(scope)];

const WALLET = {
  walletId: 'wallet-1',
  accountId: 'money-1',
  walletType: 'Primary',
  ownerType: 'Member',
  status: 'Active',
  currency: 'GBP',
  available: gbp(10000),
  pending: gbp(0),
  reserved: gbp(0),
  lifetimeCredits: gbp(10000),
  lifetimeDebits: gbp(0),
  entryCount: 1,
};

const account = (isUsable: boolean) => ({
  destinationId: 'account-1',
  kind: 'BankAccount',
  label: 'Bank ending 42',
  currency: 'GBP',
  isVerified: isUsable,
  isUsable,
  createdAt: '2027-01-01T00:00:00Z',
});

const withdrawal = {
  withdrawalId: 'withdrawal-1',
  destinationId: 'account-1',
  destinationLabel: 'Bank ending 42',
  status: 'Processing',
  gross: gbp(2000),
  fee: gbp(0),
  net: gbp(2000),
  isCancellable: false,
  requestedAt: '2027-01-02T10:00:00Z',
};

const sent = (resendAvailableInSeconds = 60) => ({
  data: {
    phoneNumber: '+44 ••••• 123',
    purpose: 'Withdrawal',
    expiresAt: '2027-01-02T10:10:00Z',
    attemptsRemaining: 5,
    resendsRemaining: 3,
    resendAvailableInSeconds,
  },
});

let mock: MockAdapter;

beforeEach(async () => {
  await clearIdempotencyKeys();
  mock = new MockAdapter(apiClient);
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: 'member-1', accountState: 'DiasporaVerified', residenceCountry: 'GB' } as never,
  });
  mock.onGet('/financial/capabilities').reply(200, {
    data: {
      gateways: ['stripe'],
      supportedMethods: ['Card'],
      currencies: [],
      currencyConversionEnabled: false,
      payoutsEnabled: true,
      payoutCountries: ['GB'],
      fraudAssessmentEnabled: false,
      searchProjectionEnabled: false,
    },
  });
  mock.onGet('/financial/currencies').reply(200, { data: [{ code: 'GBP', symbol: '£', exponent: 2 }] });
  mock.onGet('/financial/wallets/me').reply(200, { data: [WALLET] });
  mock.onGet(`${WITHDRAW}/limits`).reply(200, {
    data: { isEnabled: true, currency: 'GBP', flatFee: gbp(0), feePercentage: 0, available: gbp(10000) },
  });
  mock.onGet('/financial/withdrawals/withdrawal-1').reply(200, { data: withdrawal });
  mock.onGet(DESTINATIONS).reply(200, { data: [account(true)] });
  mock.onPost(ASK).reply(200, sent());
  mock.onPost(CONFIRM).reply(200, { data: { scope: 'withdrawal', expiresAt: '2027-01-02T10:05:00Z' } });
});

afterEach(() => {
  mock.restore();
  useAuthStore.setState({ status: 'unknown', isAuthenticated: false, user: null });
});

function renderScreen(Screen: React.ComponentType) {
  const client = new QueryClient({
    // A finished request is remembered for five minutes otherwise, and Jest waits for that.
    defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 }, mutations: { gcTime: 0 } },
  });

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

/** What the server says to one request after the next; the last answer stays. */
function answer(url: string, ...answers: Answer[]) {
  mock.onPost(url).reply((config) => {
    const next = answers.length > 1 ? answers.shift()! : answers[0];
    return next === 'nothing' ? Promise.reject(new AxiosError('Network Error', 'ERR_NETWORK', config as InternalAxiosRequestConfig)) : next;
  });
}

const posted = (url: string) =>
  mock.history.post
    .filter((request) => request.url === url)
    .map((request) => (request.data ? JSON.parse(request.data as string) : null));

async function askToWithdraw() {
  renderScreen(WithdrawScreen);
  fireEvent.press(await screen.findByText('Bank ending 42'));
  fireEvent.changeText(screen.getByLabelText(/How much would you like to withdraw/), '20');
  await waitFor(() => expect(screen.getByText('Arriving in your account')).toBeTruthy());
  fireEvent.press(screen.getByRole('button', { name: /^Withdraw, / }));
  fireEvent.press(await screen.findByRole('button', { name: 'Withdraw' }));
}

/** Types the code and hands it in. */
async function enter(code: string) {
  await waitFor(() => expect(screen.queryByText('Sending a code…')).not.toBeOnTheScreen());
  fireEvent.changeText(screen.getByTestId('step-up-code'), code);
  fireEvent.press(screen.getByRole('button', { name: 'Confirm' }));
}

describe('taking money out', () => {
  it('asks for the code, then sends the same withdrawal again', async () => {
    answer(WITHDRAW, wantsACode('withdrawal'), [200, { data: withdrawal }]);
    await askToWithdraw();

    expect(
      await screen.findByText('We texted a 6-digit code to +44 ••••• 123, so that nobody but you can take money out.')
    ).toBeTruthy();
    expect(posted(ASK)).toEqual([{ scope: 'withdrawal' }]);

    await enter('123 456');

    expect(await screen.findByText('to Bank ending 42')).toBeTruthy();
    expect(posted(CONFIRM)).toEqual([{ scope: 'withdrawal', code: '123456' }]);

    const [first, second] = posted(WITHDRAW);
    expect(first.idempotencyKey).toBeTruthy();
    expect(second).toEqual(first);
    expect(screen.queryByTestId('step-up-sheet')).toBeNull();
  });

  it('asks for no code when the server wants none', async () => {
    answer(WITHDRAW, [200, { data: withdrawal }]);
    await askToWithdraw();

    expect(await screen.findByText('to Bank ending 42')).toBeTruthy();
    expect(posted(ASK)).toEqual([]);
  });

  it('withdraws nothing and reports nothing when the sheet is closed', async () => {
    answer(WITHDRAW, wantsACode('withdrawal'));
    await askToWithdraw();
    fireEvent.press(await screen.findByTestId('overlay-close'));

    await waitFor(() => expect(screen.queryByTestId('step-up-sheet')).not.toBeOnTheScreen());
    expect(posted(WITHDRAW)).toHaveLength(1);
    expect(screen.queryByText('This needs a code from your phone.')).toBeNull();
    expect(screen.getByText('Arriving in your account')).toBeTruthy();
  });

  it('says a wrong code is wrong, and takes the right one after it', async () => {
    answer(WITHDRAW, wantsACode('withdrawal'), [200, { data: withdrawal }]);
    answer(CONFIRM, problem(400, 'Identity.Otp.IncorrectCode'), [200, { data: {} }]);
    await askToWithdraw();
    await screen.findByTestId('step-up-sheet');
    await enter('111111');

    expect(await screen.findByText('That code is not right.')).toBeTruthy();
    expect(posted(WITHDRAW)).toHaveLength(1);

    await enter('123456');
    expect(await screen.findByText('to Bank ending 42')).toBeTruthy();
  });

  it('shows what else the server said after the code, without asking for another', async () => {
    answer(WITHDRAW, wantsACode('withdrawal'), problem(422, 'financial.wallet.insufficient_funds'));
    await askToWithdraw();
    await screen.findByTestId('step-up-sheet');
    await enter('123456');

    expect(await screen.findByText('There is not enough in your wallet for this.')).toBeTruthy();
    expect(screen.queryByTestId('step-up-sheet')).toBeNull();
    expect(posted(ASK)).toHaveLength(1);
  });

  it('asks for another code when the confirmation did not last', async () => {
    answer(WITHDRAW, wantsACode('withdrawal'), wantsACode('withdrawal'), [200, { data: withdrawal }]);
    await askToWithdraw();
    await screen.findByTestId('step-up-sheet');
    await enter('123456');
    await waitFor(() => expect(posted(ASK)).toHaveLength(2));
    await enter('654321');

    expect(await screen.findByText('to Bank ending 42')).toBeTruthy();
    expect(posted(CONFIRM).map((body) => body.code)).toEqual(['123456', '654321']);
  });

  it('goes on with a code that was handed in before its answer was lost', async () => {
    answer(WITHDRAW, wantsACode('withdrawal'), [200, { data: withdrawal }]);
    answer(CONFIRM, 'nothing', problem(409, 'Identity.Otp.AlreadyUsed'));
    await askToWithdraw();
    await screen.findByTestId('step-up-sheet');
    await enter('123456');

    expect(await screen.findByText('We did not hear back.')).toBeTruthy();
    expect(posted(WITHDRAW)).toHaveLength(1);

    await enter('123456');
    expect(await screen.findByText('to Bank ending 42')).toBeTruthy();
  });
});

describe('the code itself', () => {
  beforeEach(() => {
    answer(WITHDRAW, wantsACode('withdrawal'));
  });

  it.each([
    ['could not be sent', problem(503, 'Identity.Otp.DeliveryFailed'), 'We could not send the text.'],
    ['was asked for too often', problem(429, 'Identity.Otp.ResendLimitReached'), 'We cannot send another code for now.'],
    ['may be on its way', 'nothing', 'We did not hear back.'],
  ] as [string, Answer, string][])('%s: says so, lets a code be entered and another be asked for', async (_, said, words) => {
    answer(ASK, said);
    await askToWithdraw();

    expect(await screen.findByText(words)).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('step-up-code'), '123456');
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Send a new code' })).toBeEnabled();
  });

  it('can be confirmed only when all of it is there', async () => {
    await askToWithdraw();
    await screen.findByText(/We texted a 6-digit code/);

    fireEvent.changeText(screen.getByTestId('step-up-code'), '12345');
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled();
    expect(screen.getByText('Enter all 6 digits to go on.')).toBeTruthy();

    fireEvent.changeText(screen.getByTestId('step-up-code'), '123456');
    expect(screen.queryByText('Enter all 6 digits to go on.')).toBeNull();
  });

  it('can be sent again once the wait is over, and the one typed before it is cleared', async () => {
    answer(ASK, [200, sent(1)], [200, sent(60)]);
    await askToWithdraw();

    expect(await screen.findByText('New code in 1 s')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('step-up-code'), '111111');
    fireEvent.press(await screen.findByText('Send a new code', {}, { timeout: 4000 }));

    expect(await screen.findByText('New code in 60 s')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'New code in 60 s' })).toBeDisabled();
    expect(screen.getByTestId('step-up-code').props.value).toBe('');
  });
});

describe('where the money goes', () => {
  it('asks for the code before it saves an address, and then saves it', async () => {
    mock.onGet(DESTINATIONS).reply(200, { data: [] });
    mock.onPost(ONBOARDING).reply(200, {
      data: { started: false, requiresIdentity: true, identityHint: 'your PayPal address' },
    });
    answer(IDENTITY, wantsACode('payout-destination'), [200, { data: account(true) }]);
    renderScreen(PayoutAccountsScreen);

    fireEvent.press(await screen.findByLabelText('Add a payout account'));
    fireEvent.changeText(await screen.findByLabelText('Enter your PayPal address'), 'me@example.com');
    fireEvent.press(screen.getByLabelText('Save this payout address'));

    expect(await screen.findByText(/so that nobody but you can change where your money goes/)).toBeTruthy();
    expect(posted(ASK)).toEqual([{ scope: 'payout-destination' }]);
    await enter('123456');

    await waitFor(() => expect(posted(IDENTITY)).toHaveLength(2));
    await waitFor(() => expect(screen.queryByLabelText('Save this payout address')).not.toBeOnTheScreen());
  });

  it('keeps the address that was typed when the sheet is closed', async () => {
    mock.onGet(DESTINATIONS).reply(200, { data: [] });
    mock.onPost(ONBOARDING).reply(200, {
      data: { started: false, requiresIdentity: true, identityHint: 'your PayPal address' },
    });
    answer(IDENTITY, wantsACode('payout-destination'));
    renderScreen(PayoutAccountsScreen);

    fireEvent.press(await screen.findByLabelText('Add a payout account'));
    fireEvent.changeText(await screen.findByLabelText('Enter your PayPal address'), 'me@example.com');
    fireEvent.press(screen.getByLabelText('Save this payout address'));
    fireEvent.press(await screen.findByTestId('overlay-close'));

    await waitFor(() => expect(screen.queryByTestId('step-up-sheet')).not.toBeOnTheScreen());
    expect(screen.getByLabelText('Enter your PayPal address').props.value).toBe('me@example.com');
  });

  it('asks for the code before it looks again whether an account is ready', async () => {
    mock.onGet(DESTINATIONS).reply(200, { data: [account(false)] });
    answer(REFRESH, wantsACode('payout-destination'), [200, { data: account(false) }]);
    renderScreen(PayoutAccountsScreen);

    fireEvent.press(await screen.findByText('Check again'));
    await screen.findByTestId('step-up-sheet');
    await enter('123456');

    expect(await screen.findByText(/has not finished checking this yet/)).toBeTruthy();
    expect(posted(REFRESH)).toHaveLength(2);
  });
});

it('does nothing more for somebody who left the page', async () => {
  answer(WITHDRAW, wantsACode('withdrawal'));
  await askToWithdraw();
  await screen.findByTestId('step-up-sheet');

  await act(async () => screen.unmount());
  expect(posted(WITHDRAW)).toHaveLength(1);
});

describe('the refusal', () => {
  const refused = (data: unknown) =>
    toFinancialError(new AxiosError('Forbidden', undefined, undefined, undefined, { status: 403, data } as never), 'mutating');

  it('names what the code is for, and never offers a verification instead', () => {
    const error = refused(refusal('withdrawal'));

    expect(stepUpScopeOf(error)).toBe('withdrawal');
    expect(error).toMatchObject({ message: 'This needs a code from your phone.', step: null });
  });

  it('is no other refusal', () => {
    expect(stepUpScopeOf(refused({ code: 'financial.forbidden', stepUpScope: 'withdrawal' }))).toBeNull();
    expect(stepUpScopeOf(refused({ code: 'Identity.StepUp.Required' }))).toBeNull();
    expect(stepUpScopeOf(new Error('Forbidden'))).toBeNull();
  });

  it('asks nobody who has left the page', async () => {
    const { result, unmount } = await renderHook(() => useStepUp());
    let refuse: (cause: unknown) => void = () => {};
    const outcome = result.current.run(() => new Promise((_, reject) => { refuse = reject; }));

    await act(async () => unmount());
    refuse(refused(refusal('withdrawal')));
    await expect(outcome).resolves.toBeNull();
  });

  it('lets go of the first when a second one asks', async () => {
    const { result } = await renderHook(() => useStepUp());
    const ask = () => result.current.run(() => Promise.reject(refused(refusal('withdrawal'))));
    let first: Promise<unknown> = Promise.resolve();
    await act(async () => { first = ask(); });
    await act(async () => { void ask(); });

    await expect(first).resolves.toBeNull();
    expect(result.current.sheet.request).not.toBeNull();
  });
});
