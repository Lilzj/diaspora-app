/**
 * What an organisation has, on its own page (1 Jan 2027).
 *
 * The server says who sees it, who may take money out and why somebody may not. The page says that,
 * and moves a sum once however often it is sent.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { nextPageAfter } from '@/hooks/financial';
import { formatMoney } from '@/lib/domain/money';
import { apiClient } from '@/lib/transport/apiClient';
import type { OrganizationTransaction } from '@/types/financial';
import { ORG_ID, renderScreen, resetSession, signIn } from './support/community-life';

jest.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
  useLocalSearchParams: () => ({ id: '7c1e0f9a-2b7c-4d1a-9a55-0b6d2f4e4f1c' }),
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));

/* eslint-disable import/first */
import OrganizationWalletScreen from '../community-life/org/wallet/[id]';
/* eslint-enable import/first */

// The first render loads a whole screen through real hooks.
jest.setTimeout(60000);

const WALLET = `/financial/organizations/${ORG_ID}/wallet`;
const HISTORY = `${WALLET}/transactions`;
const TAKE_OUT = `${WALLET}/take-out`;
const OWNER_ONLY = 'Only an owner can take money out of this wallet.';

const rupees = (major: number) => ({
  amount: major, currency: 'MUR', minorUnits: major * 100, exponent: 2, symbol: 'Rs',
});

const wallet = (over: object = {}) => ({
  walletId: 'wallet-1', accountId: 'account-1', walletType: 'Primary', ownerType: 'Organization', status: 'Active',
  currency: 'MUR', available: rupees(500), pending: rupees(0), reserved: rupees(0), lifetimeCredits: rupees(500),
  lifetimeDebits: rupees(0), entryCount: 1, lastEntryAt: null, statusReason: null, ...over,
});

const held = (over: object = {}) => ({
  data: {
    organizationId: ORG_ID, name: 'Supper Club', wallets: [wallet()], canTakeOut: true, refusalMessage: null, ...over,
  },
});

const change = (id: string, over: object = {}, by: string | null = 'Ben'): OrganizationTransaction => ({
  transaction: {
    transactionId: id, transactionType: 'DirectPayment', status: 'Completed', amount: rupees(500),
    description: 'Entry to Supper', reason: 'A payment', direction: 'Credit', paymentIntentId: 'payment-1',
    entryCount: 2, occurredAt: '2027-01-01T10:00:00Z', ...over,
  },
  by: by === null ? null : { userId: 'ben', name: by, isErased: false },
});

let server: MockAdapter;

beforeEach(() => {
  server = new MockAdapter(apiClient);
  jest.mocked(router.push).mockClear();
  signIn({ accountState: 'DiasporaVerified' });
  server.onGet('/financial/currencies').reply(200, {
    data: [{ code: 'MUR', name: 'Mauritian rupee', symbol: 'Rs', exponent: 2, isActive: true }],
  });
  server.onGet(HISTORY).reply(200, { data: [change('one')] });
});

afterEach(() => {
  server.restore();
  resetSession();
});

async function open() {
  renderScreen(<OrganizationWalletScreen />);
  await screen.findAllByText('Supper Club', {}, { timeout: 40000 });
}

async function enter(amount: string) {
  fireEvent.press(await screen.findByRole('button', { name: 'Take out MUR' }));
  fireEvent.changeText(await screen.findByLabelText(/^How much/), amount);
}

it('says what came in and from whom, and leads to the payment', async () => {
  server.onGet(WALLET).reply(200, held());
  await open();

  fireEvent.press(await screen.findByLabelText(/^Entry to Supper\. From Ben\./));
  expect(router.push).toHaveBeenCalledWith('/wallet/payments/payment-1');
});

it('says who took money out, and names nobody for what staff did', async () => {
  server.onGet(WALLET).reply(200, held());
  server.onGet(HISTORY).reply(200, {
    data: [
      change('two', { transactionType: 'InternalTransfer', direction: 'Debit', paymentIntentId: null }, 'Amara'),
      change('three', { transactionType: 'DirectPaymentRefund', direction: 'Debit', description: 'Refund: Entry to Supper' }, null),
    ],
  });
  await open();

  expect(await screen.findByLabelText(/^Taken out\. By Amara\./)).toBeTruthy();
  expect(screen.getByText(/^Given back/)).toBeTruthy();
});

it('takes money out once, also when the answer was lost', async () => {
  server.onGet(WALLET).reply(200, held());
  server.onPost(TAKE_OUT).networkErrorOnce();
  server.onPost(TAKE_OUT).reply(200, { data: change('two').transaction });
  await open();
  await enter('200');

  const confirm = () => screen.getByRole('button', { name: /^Take out, / });
  await act(async () => fireEvent.press(confirm()));
  await waitFor(() => expect(server.history.post).toHaveLength(1));
  await waitFor(() => expect(confirm()).toBeEnabled());
  await act(async () => fireEvent.press(confirm()));

  expect(await screen.findByText(`You took ${formatMoney(rupees(200))} out`)).toBeTruthy();
  const [first, second] = server.history.post.map(({ data }) => JSON.parse(data));
  expect(first).toMatchObject({ amount: 200, currency: 'MUR' });
  expect(second).toEqual(first);
});

it('takes out no more than there is', async () => {
  server.onGet(WALLET).reply(200, held());
  await open();
  await enter('501');

  expect(await screen.findByText(`There is ${formatMoney(rupees(500))} in the wallet.`)).toBeTruthy();
  expect(screen.getByRole('button', { name: /^Take out/, disabled: true })).toBeTruthy();
});

it('tells somebody who may not take it out why, in the words of the server', async () => {
  server.onGet(WALLET).reply(200, held({ canTakeOut: false, refusalMessage: OWNER_ONLY }));
  await open();

  expect(await screen.findByText(OWNER_ONLY)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Take out/ })).toBeNull();
});

it('says why a wallet is frozen and where to appeal', async () => {
  server.onGet(WALLET).reply(200, held({ wallets: [wallet({ status: 'Frozen', statusReason: 'Two payments were reported.' })] }));
  await open();

  expect(await screen.findByText(/^Two payments were reported\. Nobody can pay into it/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Take out/ })).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Appeal' }));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/profile/appeals', params: { type: 'Money', targetId: 'wallet-1' },
  });
});

it('says that nobody has paid yet only when that is so', async () => {
  server.onGet(WALLET).reply(200, held({ wallets: [] }));
  server.onGet(HISTORY).reply(200, { data: [] });
  await open();

  expect(await screen.findByText('Nobody has paid yet')).toBeTruthy();
});

it('does not take a history that could not be read for an empty one', async () => {
  server.onGet(WALLET).reply(200, held());
  server.onGet(HISTORY).reply(403, {});
  await open();

  await waitFor(() => expect(server.history.get.some(({ url }) => url === HISTORY)).toBe(true));
  await expect(screen.findByText('Nobody has paid yet', {}, { timeout: 500 })).rejects.toThrow();
});

it('tells anybody else who can see it', async () => {
  server.onGet(WALLET).reply(404, { code: 'financial.organization_wallet.not_found', detail: 'That wallet does not exist.' });
  server.onGet(HISTORY).reply(404, { code: 'financial.organization_wallet.not_found' });
  renderScreen(<OrganizationWalletScreen />);

  expect(await screen.findByText('Only the owners and administrators of an organisation see its wallet.', {}, { timeout: 40000 }))
    .toBeTruthy();
});

describe('the next page of the history', () => {
  const at = (occurredAt: string, ...ids: string[]) => ids.map((id) => change(id, { occurredAt }));

  it('starts at the last moment shown, and names what was shown at it', () => {
    const page = [...at('2027-01-02T10:00:00Z', 'a'), ...at('2027-01-01T10:00:00Z', 'b', 'c')];

    expect(nextPageAfter(page, undefined, 3)).toEqual({ before: '2027-01-01T10:00:00Z', excludeIds: ['b', 'c'] });
  });

  it('keeps the names while the moment stays the same, and drops them after it', () => {
    const cursor = { before: '2027-01-01T10:00:00Z', excludeIds: ['a', 'b'] };

    expect(nextPageAfter(at('2027-01-01T10:00:00Z', 'c', 'd'), cursor, 2)?.excludeIds).toEqual(['a', 'b', 'c', 'd']);
    expect(nextPageAfter(at('2026-12-31T10:00:00Z', 'c', 'd'), cursor, 2)?.excludeIds).toEqual(['c', 'd']);
  });

  it('is none after a page that was not full', () => {
    expect(nextPageAfter(at('2027-01-01T10:00:00Z', 'a'), undefined, 2)).toBeUndefined();
    expect(nextPageAfter([], undefined, 2)).toBeUndefined();
  });
});
