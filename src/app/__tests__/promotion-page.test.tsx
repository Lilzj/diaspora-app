/**
 * What a promotion's pages say about it, and what somebody can do there (1 Jan 2027).
 *
 * "Run it for longer" ordered the days as soon as it was pressed: it showed no price, and no provider was asked for the
 * money, so nobody could pay for them. "Renew it automatically" kept a wish that nothing acts on. One that waited for
 * its payment said that it starts on the day it was ordered, and had no way to that payment. The wallet showed the
 * platform's own code of what was bought.
 */
import React from 'react';
import { Linking } from 'react-native';
import MockAdapter from 'axios-mock-adapter';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { clearIdempotencyKeys } from '@/lib/domain/idempotency';
import { apiClient } from '@/lib/transport/apiClient';
import { PricingProvider } from '@/providers/pricing-provider';
import type { Placement } from '@/types/financial';
import PromoteScreen from '../monetization/promote';
import PromotionDetailScreen from '../monetization/promotions/[id]';
import PlacementDetailScreen from '../wallet/placements/[id]';
import PurchasesScreen from '../wallet/purchases';
import { renderScreen, resetSession, signIn } from './support/community-life';

// The first render loads a whole screen; it can outlast five seconds on a cold run.
jest.setTimeout(30000);

const DAY = 86_400_000;
const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString();

const ID = '01a05770-33f2-7600-8000-0000000000d1';
const PAYMENT = '01a05770-33f2-7600-8000-0000000000e1';
const CODE = 'marketplace.listing.boost.7d';
const PAGE = 'https://checkout.stripe.com/c/pay/cs_test_1';

const usd = (minorUnits: number) => ({ amount: minorUnits / 100, currency: 'USD', minorUnits, exponent: 2, symbol: '$' });

const RUNNING: Placement = {
  placementId: ID,
  subjectType: 'MarketplaceListing',
  subjectId: 'listing-1',
  kind: 'Boost',
  status: 'Active',
  isActive: true,
  isPaid: true,
  autoRenewEnabled: false,
  pausedAt: null,
  priorityWeight: 1.5,
  productCode: CODE,
  countryCode: null,
  policyVersion: null,
  startsAt: inDays(-5),
  endsAt: inDays(2),
};
const UNPAID: Placement = { ...RUNNING, status: 'Scheduled', isActive: false, isPaid: false, startsAt: inDays(-1), endsAt: inDays(6) };
const WAITING: Placement = { ...RUNNING, status: 'Scheduled', isActive: false, startsAt: inDays(3), endsAt: inDays(10) };

const PRODUCT = {
  productId: 'product-1',
  code: CODE,
  name: 'Boost for a week',
  description: 'Shown higher up for a week.',
  category: 'BoostedListing',
  subjectType: 'MarketplaceListing',
  status: 'Active',
  price: usd(499),
  durationDays: 7,
  placementKind: 'Boost',
  priorityWeight: 1.5,
  isRenewable: true,
  isAvailable: true,
  sortOrder: 1,
};

const payment = (status: string, nextAction: string | null = null) => ({
  paymentIntentId: PAYMENT,
  status,
  amount: usd(499),
  captured: usd(0),
  refunded: usd(0),
  refundableRemaining: usd(0),
  methodKind: 'Card',
  nextAction,
  attemptCount: 1,
  refunds: [],
  expiresAt: inDays(6),
  createdAt: inDays(0),
});

const purchase = (placement: Placement, status: string) => ({
  purchaseId: 'purchase-1',
  productCode: CODE,
  category: 'BoostedListing',
  status,
  subjectType: placement.subjectType,
  subjectId: placement.subjectId,
  listPrice: usd(499),
  discount: usd(0),
  paid: usd(499),
  paymentIntentId: PAYMENT,
  placement,
  payment: payment(status === 'Pending' ? 'RequiresAction' : 'Captured'),
  createdAt: inDays(-5),
});

let mock: MockAdapter;

beforeEach(async () => {
  await clearIdempotencyKeys();
  signIn({ accountState: 'DiasporaVerified' } as never);
  mock = new MockAdapter(apiClient);
  mock.onGet('/financial/capabilities').reply(200, { data: { gateways: ['Stripe'], supportedMethods: ['Card'], currencies: [] } });
  mock.onGet('/financial/wallets/me').reply(200, { data: [] });
  (useLocalSearchParams as jest.Mock).mockReturnValue({ id: ID });
  (router.push as jest.Mock).mockClear();
});

afterEach(() => {
  mock.restore();
  resetSession();
});

function serve(placement: Placement, status: string, products = [PRODUCT]) {
  mock.onGet('/financial/placements/me').reply(200, { data: [placement] });
  mock.onGet('/financial/purchases').reply(200, { data: [purchase(placement, status)] });
  mock.onGet('/financial/catalog').reply(200, { data: products });
}

function show(Screen: React.ComponentType) {
  renderScreen(
    <PricingProvider>
      <Screen />
    </PricingProvider>
  );
}

const button = (name: RegExp) => screen.queryByRole('button', { name });

describe('the page of a promotion', () => {
  it('shows what more days cost before it orders them, and then sends its buyer to the payment', async () => {
    serve(RUNNING, 'Completed');
    mock.onPost(`/financial/placements/${ID}/renew`).reply(200, {
      data: { ...purchase(RUNNING, 'Pending'), purchaseId: 'purchase-2', payment: payment('Draft') },
    });
    mock.onPost(`/financial/payment-intents/${PAYMENT}/authorize`).reply(200, { data: payment('RequiresAction', PAGE) });
    mock.onGet(`/financial/payment-intents/${PAYMENT}`).reply(200, { data: payment('RequiresAction', PAGE) });
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);

    show(PromotionDetailScreen);
    fireEvent.press(await screen.findByRole('button', { name: /^Run it for longer\. Adds 7 days for .*4\.99/ }));

    const pay = await screen.findByRole('button', { name: /^Confirm and pay/ });
    await waitFor(() => expect(pay).toBeEnabled());
    expect(mock.history.post).toHaveLength(0);

    fireEvent.press(pay);

    await waitFor(() => expect(open).toHaveBeenCalledWith(PAGE));
    expect(JSON.parse(mock.history.post[0].data)).toMatchObject({ methodKind: 'Card', idempotencyKey: expect.any(String) });
    open.mockRestore();
  });

  it('offers no days that it cannot sell, and no renewal by itself', async () => {
    serve(RUNNING, 'Completed', []);

    show(PromotionDetailScreen);

    expect(await screen.findByRole('button', { name: /^Pause this promotion/ })).toBeTruthy();
    expect(button(/^Run it for longer/)).toBeNull();
    expect(screen.queryByText(/automatically/i)).toBeNull();
  });

  it('says that one waits for its payment, and leads there', async () => {
    serve(UNPAID, 'Pending');

    show(PromotionDetailScreen);

    expect(await screen.findByText('Waiting for its payment')).toBeTruthy();
    expect(screen.queryByLabelText(/^(Starts|Started|Ends): /)).toBeNull();
    expect(button(/^Run it for longer/)).toBeNull();

    fireEvent.press(button(/^Finish the payment/)!);
    expect(router.push).toHaveBeenCalledWith(`/wallet/payments/${PAYMENT}`);
  });

  it.each([
    ['is paid for', WAITING],
    ['may be paid for, as far as an older server says', { ...WAITING, isPaid: undefined }],
  ])('names the first day of one that %s', async (_what, placement) => {
    serve(placement, 'Completed');

    show(PromotionDetailScreen);

    expect(await screen.findByLabelText(/^Starts: /)).toBeTruthy();
    expect(button(/^Finish the payment/)).toBeNull();
  });
});

describe('its page in the wallet, which every notice about it opens', () => {
  it.each([
    ['waits for its payment', UNPAID, /starts as soon as its payment comes in/, /^Finish the payment/],
    ['waits for its day', WAITING, /^It starts on /, /^Add days or pause it/],
    ['runs', RUNNING, /^Running until /, /^Add days or pause it/],
  ])('says that it %s, and leads to what can be done', async (_what, placement, says, leads) => {
    serve(placement, 'Completed');

    show(PlacementDetailScreen);

    expect(await screen.findByText(says)).toBeTruthy();
    expect(await screen.findByText(PRODUCT.name)).toBeTruthy();
    expect(screen.queryByText(CODE)).toBeNull();

    fireEvent.press(button(leads)!);
    expect(router.push).toHaveBeenCalledWith(`/monetization/promotions/${ID}`);
  });
});

describe('buying one', () => {
  /** Orders it on the page that an item's own page leads to, and gives back what was sent. */
  async function order(running: Placement[], mine: Placement[]) {
    (useLocalSearchParams as jest.Mock).mockReturnValue({
      subjectType: 'MarketplaceListing',
      subjectId: 'listing-1',
      title: 'A bicycle',
      productCode: CODE,
    });
    mock.onGet('/financial/placements/MarketplaceListing/listing-1').reply(200, { data: running });
    mock.onGet('/financial/placements/me').reply(200, { data: mine });
    mock.onGet('/financial/catalog').reply(200, { data: [PRODUCT] });
    mock.onPost('/financial/purchases').reply(200, { data: { ...purchase(WAITING, 'Pending'), payment: payment('Draft') } });
    mock.onPost(`/financial/payment-intents/${PAYMENT}/authorize`).reply(200, { data: payment('RequiresAction', PAGE) });
    mock.onGet(`/financial/payment-intents/${PAYMENT}`).reply(200, { data: payment('RequiresAction', PAGE) });
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);

    show(PromoteScreen);
    fireEvent.press(await screen.findByRole('button', { name: /^Review this promotion/ }));
    const pay = await screen.findByRole('button', { name: /^Confirm and pay/ });
    await waitFor(() => expect(pay).toBeEnabled());
    fireEvent.press(pay);
    await waitFor(() => expect(open).toHaveBeenCalledWith(PAGE));
    open.mockRestore();

    return JSON.parse(mock.history.post[0].data) as { startsAt?: string };
  }

  it('starts with its payment while nothing else is promoted or paid for', async () => {
    const unpaid = { ...UNPAID, placementId: 'another' };
    const elsewhere = { ...RUNNING, placementId: 'another', subjectId: 'listing-2' };

    await expect(order([], [unpaid, elsewhere])).resolves.not.toHaveProperty('startsAt');
    expect(screen.queryByText(/Anything you buy now/)).toBeNull();
  });

  it('starts when the one that runs ends, and says so before', async () => {
    await expect(order([RUNNING], [RUNNING])).resolves.toMatchObject({ startsAt: RUNNING.endsAt });
    expect(screen.getByText(/^A boost promotion is running on this until .*\. Anything you buy now starts when that one ends\.$/)).toBeTruthy();
  });

  it('starts after the one they have paid for and that has not begun', async () => {
    await expect(order([], [WAITING])).resolves.toMatchObject({ startsAt: WAITING.endsAt });
    expect(screen.getByText('A promotion is waiting')).toBeTruthy();
  });

  it('leads to their own things when nothing is named', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({});

    show(PromoteScreen);

    for (const [offer, list] of [
      ['Boost a listing', '/my-listings'],
      ['Boost a job', '/job/mine'],
      ['Feature a service', '/my-listings'],
      ['Sponsor an event', '/creator'],
      ['Promote an organisation', '/community-life/dashboard'],
    ]) {
      fireEvent.press(await screen.findByText(offer));
      expect(router.push).toHaveBeenLastCalledWith(list);
    }
    expect(screen.queryByText(/update/)).toBeNull();
  });
});

describe('the purchases', () => {
  it('have the names of what was bought, and keep what does not run apart from what does', async () => {
    serve(UNPAID, 'Pending');

    show(PurchasesScreen);

    expect(await screen.findByText(PRODUCT.name)).toBeTruthy();
    expect(screen.queryByText(CODE)).toBeNull();
    expect(screen.getByText('Not running at the moment')).toBeTruthy();
    expect(screen.getByText('Waiting for its payment')).toBeTruthy();
    expect(screen.queryByText('Running now')).toBeNull();
  });
});
