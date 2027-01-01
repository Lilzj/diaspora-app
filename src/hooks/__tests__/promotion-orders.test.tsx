/**
 * An order for a promotion, and for more days of one (1 Jan 2027).
 *
 * The app keeps a key for an order, so that a second press is the same order. Two things went wrong with it. An order
 * that differed only in its code, its day or how it is paid was sent under the key of the first, which the platform
 * refuses. And one whose payment had failed was answered with that failure again for as long as the key was kept.
 *
 * Ordering more days had a third: no provider was asked for the payment, so nobody could pay for them.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, renderHook } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { apiClient } from '@/lib/transport/apiClient';
import { clearIdempotencyKeys } from '@/lib/domain/idempotency';
import { useAuthStore } from '@/store/auth';
import type { MonetizationPurchase, PurchaseProductRequest } from '@/types/financial';
import type { Promotion } from '@/types/monetization';
import { usePurchaseProduct } from '../financial';
import { useRenewPromotion } from '../monetization';

const PLACEMENT = '01a05770-33f2-7600-8000-0000000000d1';
const PAYMENT = '01a05770-33f2-7600-8000-0000000000e1';
const PAGE = 'https://checkout.stripe.com/c/pay/cs_test_1';

const ORDER: PurchaseProductRequest = {
  productCode: 'marketplace.listing.boost.7d',
  subjectType: 'MarketplaceListing',
  subjectId: 'listing-1',
  methodKind: 'Card',
};
const PROMOTION = { placementId: PLACEMENT, productCode: ORDER.productCode, subjectId: 'listing-1' } as Promotion;

let mock: MockAdapter;
let client: QueryClient;
let sent: Record<string, unknown>[];

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);

/** What the platform answers to an order, with the payment it opened for it. */
const order = (status: string, payment: string | null = 'Draft') => ({
  data: {
    purchaseId: `purchase-${sent.length}`,
    status,
    payment: payment ? { paymentIntentId: PAYMENT, status: payment, nextAction: null } : null,
  },
});

/** Has the platform answer orders sent to an address, one after the other, and keeps what it was sent. */
function takeOrders(address: string, ...answers: (() => [number, unknown])[]) {
  mock.onPost(address).reply((config) => {
    sent.push(JSON.parse(config.data ?? '{}'));
    return answers[Math.min(sent.length, answers.length) - 1]();
  });
}

const keys = () => sent.map((request) => request.idempotencyKey);
const handedOver = () => mock.history.post.filter((request) => request.url?.endsWith('/authorize')).length;

beforeEach(async () => {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  mock = new MockAdapter(apiClient);
  mock.onPost(`/financial/payment-intents/${PAYMENT}/authorize`).reply(200, {
    data: { paymentIntentId: PAYMENT, status: 'RequiresAction', nextAction: PAGE },
  });
  sent = [];
  await clearIdempotencyKeys();
  useAuthStore.setState({
    isAuthenticated: true,
    user: { userId: 'member', accountState: 'DiasporaVerified' } as never,
  });
});

afterEach(() => {
  client.clear();
  mock.restore();
});

describe.each([
  {
    what: 'a promotion',
    address: '/financial/purchases',
    useOrder: () => {
      const { mutateAsync } = usePurchaseProduct();
      return (methodKind: PurchaseProductRequest['methodKind']) => mutateAsync({ ...ORDER, methodKind });
    },
  },
  {
    what: 'more days of one',
    address: `/financial/placements/${PLACEMENT}/renew`,
    useOrder: () => {
      const { mutateAsync } = useRenewPromotion();
      return (methodKind: string | undefined) => mutateAsync({ promotion: PROMOTION, methodKind });
    },
  },
])('an order for $what', ({ address, useOrder }) => {
  async function place(...methods: PurchaseProductRequest['methodKind'][]) {
    const { result } = renderHook(useOrder, { wrapper });
    const placed: MonetizationPurchase[] = [];

    for (const method of methods) {
      await act(async () => {
        placed.push(await result.current(method));
      });
    }

    return placed;
  }

  it('asks the provider for the payment, and gives back the page to pay on', async () => {
    takeOrders(address, () => [200, order('Pending')]);

    const [placed] = await place('Card');

    expect(handedOver()).toBe(1);
    expect(placed.payment?.nextAction).toBe(PAGE);
  });

  it('asks nobody for a payment that there is not, or that has come in', async () => {
    takeOrders(address, () => [200, order('Completed', null)], () => [200, order('Completed', 'Captured')]);

    await place('Card', 'Card');

    expect(handedOver()).toBe(0);
  });

  it('is the same order when it is pressed again, and another one when it is paid another way', async () => {
    takeOrders(address, () => [200, order('Pending')]);

    await place('Card', 'Card', 'Wallet');

    const [first, again, otherwise] = keys();
    expect(first).toBeTruthy();
    expect(again).toBe(first);
    expect(otherwise).not.toBe(first);
  });

  it.each(['Failed', 'Cancelled'])('is placed once more when the one before ended %s', async (status) => {
    takeOrders(address, () => [200, order(status, status)], () => [200, order('Pending')]);

    const [placed] = await place('Card');

    expect(sent).toHaveLength(2);
    expect(keys()[1]).not.toBe(keys()[0]);
    expect(placed.status).toBe('Pending');
    expect(handedOver()).toBe(1);
  });

  it('is not placed again and again when every one of them ends at once', async () => {
    takeOrders(address, () => [200, order('Failed', 'Failed')]);

    const [placed] = await place('Card');

    expect(sent).toHaveLength(2);
    expect(placed.status).toBe('Failed');
    expect(handedOver()).toBe(0);
  });
});

it.each([
  ['its code', { promotionCode: 'WELCOME10' }],
  ['its day', { startsAt: '2027-02-01T10:00:00Z' }],
  ['what it is for', { subjectId: 'listing-2' }],
])('takes an order that differs in %s for another order', async (_what, other) => {
  takeOrders('/financial/purchases', () => [200, order('Pending')]);
  const { result } = renderHook(() => usePurchaseProduct(), { wrapper });

  await act(async () => {
    await result.current.mutateAsync(ORDER);
    await result.current.mutateAsync({ ...ORDER, ...other });
    await result.current.mutateAsync(ORDER);
  });

  const [first, different, again] = keys();
  expect(different).not.toBe(first);
  expect(again).toBe(first);
});
