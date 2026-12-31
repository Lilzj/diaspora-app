/**
 * What paying for a membership says and does when the server does not take the payment — 31 Dec 2026.
 *
 * The server holds a payment against what the membership costs, and may refuse it at any step. The
 * real screen, hooks and API client run here, against a server that answers as the platform does.
 */
import React from 'react';
import { AxiosError } from 'axios';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { ThemeProvider } from '@/design-system';
import { clearIdempotencyKeys } from '@/lib/domain/idempotency';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import MembershipManageScreen from '../community-life/membership/manage';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

jest.setTimeout(30000);

const ID = '01a05770-33f2-7600-8000-0000000000a1';
const ORGANISATION = '01a05770-33f2-7600-8000-0000000000b1';
const MEMBERSHIP = `/communities/memberships/${ID}`;
const PAYMENTS = '/financial/payment-intents';

const NOT_CHARGED = /not been charged/i;

let mock: MockAdapter;
let client: QueryClient;
/** What the server holds. */
let membership: { status: string; pounds: number | null };
/** What the app asked to pay, one entry for each time it asked. */
let asked: { amount: number; idempotencyKey: string }[];
/** What the next request to an address gets in place of its usual answer. */
let instead: Partial<Record<'capture' | 'attach' | 'renew', () => [number, unknown]>>;
/** The payments there are, by the key that started them. */
let payments: Map<string, { paymentIntentId: string; status: string }>;

const pounds = (amount: number) => ({ amount, currency: 'GBP', minorUnits: amount * 100, exponent: 2, symbol: '£' });
const refused = (code: string): [number, unknown] => [409, { status: 409, title: 'Conflict', detail: 'For the log.', code }];
const byId = (url?: string) => [...payments.values()].find((payment) => url?.includes(payment.paymentIntentId))!;

function wire() {
  return {
    membershipId: ID,
    organizationId: ORGANISATION,
    organizationName: 'Ghana Union',
    tierId: 'tier',
    tierName: 'Family',
    status: membership.status,
    price: membership.pounds === null ? null : pounds(membership.pounds),
    billingPeriod: 'Yearly',
    benefits: [],
    isRenewable: false,
    grantsBenefits: false,
    history: [],
  };
}

function answer(step: keyof typeof instead, usual: (config: { url?: string }) => [number, unknown]) {
  return (config: { url?: string }) => {
    const once = instead[step];
    delete instead[step];
    return once ? once() : usual(config);
  };
}

function moveTo(status: string) {
  return (config: { url?: string }): [number, unknown] => {
    const payment = byId(config.url);
    payment.status = status;
    return [200, { data: payment }];
  };
}

beforeEach(async () => {
  membership = { status: 'Approved', pounds: 25 };
  asked = [];
  instead = {};
  payments = new Map();
  await clearIdempotencyKeys();

  mock = new MockAdapter(apiClient);
  mock.onGet(MEMBERSHIP).reply(() => [200, { data: wire() }]);
  mock.onPost(PAYMENTS).reply((config) => {
    const { amount, idempotencyKey } = JSON.parse(config.data);
    asked.push({ amount, idempotencyKey });
    if (!payments.has(idempotencyKey)) {
      payments.set(idempotencyKey, { paymentIntentId: `payment-${payments.size + 1}`, status: 'Created' });
    }
    return [200, { data: payments.get(idempotencyKey) }];
  });
  mock.onPost(/\/authorize$/).reply(moveTo('Authorized'));
  mock.onPost(/\/capture$/).reply(answer('capture', moveTo('Captured')));
  mock.onGet(/\/payment-intents\/payment-\d+$/).reply((config) => [200, { data: byId(config.url) }]);
  mock.onPost(`${MEMBERSHIP}/payments`).reply(answer('attach', () => {
    membership.status = 'Active';
    return [200, { data: wire() }];
  }));
  mock.onPost(`${MEMBERSHIP}/renew`).reply(answer('renew', () => {
    membership.status = 'Active';
    return [200, { data: wire() }];
  }));

  jest.mocked(useLocalSearchParams).mockReturnValue({ membershipId: ID });
  jest.mocked(router.push).mockClear();
  // `status` too: a first request that finds it 'unknown' looks for a stored session, and signs the member out.
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: 'member', accountState: 'DiasporaVerified' } as never,
  });
});

afterEach(() => {
  client.clear();
  mock.restore();
  useAuthStore.setState({ status: 'unknown', isAuthenticated: false, user: null });
});

function open() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });

  render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <MembershipManageScreen />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

async function press(label: string) {
  const button = await screen.findByRole('button', { name: label });
  // A press on a button that is switched off does nothing, and says nothing about it.
  expect(button).toBeEnabled();
  await act(async () => {
    fireEvent.press(button);
  });
}

const attached = () =>
  mock.history.post.filter(({ url }) => url === `${MEMBERSHIP}/payments`).map(({ data }) => JSON.parse(data).paymentIntentId);

it('pays what the membership costs and shows it as active', async () => {
  open();
  await press('Pay and activate');

  expect(await screen.findByText('Active')).toBeTruthy();
  expect(asked.map(({ amount }) => amount)).toEqual([25]);
  expect(attached()).toEqual(['payment-1']);
});

it('says that the price has changed, shows the new one, and starts a payment of its own for it', async () => {
  instead.capture = () => {
    membership.pounds = 30;
    return refused('financial.membership.amount_mismatch');
  };
  open();
  await press('Pay and activate');

  expect(await screen.findByText('The price of this membership has changed.')).toBeTruthy();
  expect(screen.getByText(NOT_CHARGED)).toBeTruthy();
  await waitFor(() => expect(screen.getAllByLabelText(/30/).length).toBeGreaterThan(0));

  await press('Pay and activate');

  expect(await screen.findByText('Active')).toBeTruthy();
  expect(asked.map(({ amount }) => amount)).toEqual([25, 30]);
  expect(attached()).toEqual(['payment-2']);
});

it('starts a new payment after one that was called off, at the same price as well', async () => {
  instead.capture = () => refused('financial.membership.not_payable');
  open();
  await press('Pay and activate');

  expect(await screen.findByText('This membership cannot be paid for at the moment.')).toBeTruthy();
  expect(screen.getByText(NOT_CHARGED)).toBeTruthy();

  await press('Pay and activate');

  expect(await screen.findByText('Active')).toBeTruthy();
  expect(attached()).toEqual(['payment-2']);
});

it.each([
  'financial.membership.amount_mismatch',
  'financial.membership.not_payable',
  'financial.membership.payment_already_bound',
  'financial.membership.refund_asked',
])('says that money which was taken is asked back when the answer to it is %s', async (code) => {
  instead.attach = () => refused(code);
  open();
  await press('Pay and activate');

  expect(await screen.findByText('Your payment did not buy this membership.')).toBeTruthy();
  expect(screen.getByText(/asked our team to return your money/)).toBeTruthy();
  expect(screen.queryByText(NOT_CHARGED)).toBeNull();
});

it('goes on with the same payment when nothing was heard after the money was taken', async () => {
  instead.attach = () => {
    throw new AxiosError('timeout', 'ECONNABORTED');
  };
  open();
  await press('Pay and activate');

  expect(await screen.findByText('We did not hear back in time.')).toBeTruthy();

  await press('Pay and activate');

  expect(await screen.findByText('Active')).toBeTruthy();
  expect(new Set(asked.map(({ idempotencyKey }) => idempotencyKey)).size).toBe(1);
  expect(mock.history.post.filter(({ url }) => url?.endsWith('/capture'))).toHaveLength(1);
  expect(attached()).toEqual(['payment-1', 'payment-1']);
});

it('has the server decide about money that was taken before the price changed', async () => {
  instead.attach = () => {
    membership.pounds = 30;
    throw new AxiosError('timeout', 'ECONNABORTED');
  };
  open();
  await press('Pay and activate');
  await waitFor(() => expect(screen.getAllByLabelText(/30/).length).toBeGreaterThan(0));

  instead.attach = () => refused('financial.membership.amount_mismatch');
  await press('Pay and activate');

  expect(await screen.findByText('Your payment did not buy this membership.')).toBeTruthy();
  expect(attached()).toEqual(['payment-1', 'payment-1']);
  expect(payments.size).toBe(1);
});

it('renews a membership without a price by asking', async () => {
  membership = { status: 'RenewalDue', pounds: null };
  open();
  await press('Renew membership');

  expect(await screen.findByText('Active')).toBeTruthy();
  expect(asked).toEqual([]);
});

it('renews a membership that has a price by now by paying for it', async () => {
  membership = { status: 'RenewalDue', pounds: null };
  instead.renew = () => {
    membership.pounds = 25;
    return refused('communities.membership.renewed-by-paying');
  };
  open();
  await press('Renew membership');

  expect(await screen.findByText('This membership has a price now.')).toBeTruthy();

  await press('Pay and renew');

  expect(await screen.findByText('Active')).toBeTruthy();
  expect(screen.queryByText('This membership has a price now.')).toBeNull();
  expect(asked.map(({ amount }) => amount)).toEqual([25]);
});

it.each([25, null])('lets somebody join again once a membership has expired (price: %s)', async (price) => {
  membership = { status: 'Expired', pounds: price };
  open();
  await press('Join again');

  expect(router.push).toHaveBeenCalledWith(`/community-life/membership/${ORGANISATION}`);
  expect(screen.queryByRole('button', { name: 'Renew membership' })).toBeNull();
});
