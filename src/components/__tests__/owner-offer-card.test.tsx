/**
 * The owner's card on a home or a listing (24 Dec 2026): it asks before it shows the item to everybody, says what
 * happened only once the server has, and shows a refusal in the server's own words.
 */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import MockAdapter from 'axios-mock-adapter';
import { router } from 'expo-router';

import { OwnerOfferCard } from '@/components/OwnerOfferCard';
import type { OfferKind, OwnerOffer } from '@/lib/domain/back-on-offer';
import { apiClient } from '@/lib/transport/apiClient';

const mockShowAlert = jest.fn();
const mockShowToast = jest.fn();
jest.mock('@/providers/notification-provider', () => ({
  useNotification: () => ({ showAlert: mockShowAlert, showToast: mockShowToast }),
}));

const ID = '01a13a4e-b829-79a1-9800-8fe91eed58d1';
const RAN_OUT: OwnerOffer = { standing: 'It was on offer until 3 Dec.', move: 'putBack' };

type AlertButton = { text: string; onPress?: () => void };
const lastAlert = () => mockShowAlert.mock.calls.at(-1)?.[0] as { title: string; message: string; buttons?: AlertButton[] };
const pressInAlert = (text: string) => act(() => lastAlert().buttons?.find((button) => button.text === text)?.onPress?.());

const onChanged = jest.fn();
const onEdit = jest.fn();
let api: MockAdapter;

function renderCard(offer: OwnerOffer, kind: OfferKind = 'Marketplace') {
  const client = new QueryClient();
  const invalidate = jest.spyOn(client, 'invalidateQueries');
  render(
    <QueryClientProvider client={client}>
      <OwnerOfferCard
        kind={kind}
        id={ID}
        title="A bicycle"
        offer={offer}
        analyticsRoute={`/analytics/content/listing/${ID}`}
        onEdit={onEdit}
        onChanged={onChanged}
      />
    </QueryClientProvider>
  );
  return invalidate;
}

beforeEach(() => {
  jest.clearAllMocks();
  api = new MockAdapter(apiClient);
});
afterEach(() => api.restore());

it('says where it stands, leads to its figures, and has no button while it is on offer', () => {
  renderCard({ standing: 'On offer until 22 Feb.', move: null });

  expect(screen.getByText('On offer until 22 Feb.')).toBeTruthy();
  expect(screen.queryByText('Put back on offer')).toBeNull();
  fireEvent.press(screen.getByText('How it is doing'));
  expect(router.push).toHaveBeenCalledWith(`/analytics/content/listing/${ID}`);
});

it.each([
  ['Marketplace', 'Boost this listing', 'MarketplaceListing'],
  ['Housing', 'Feature this property', 'HousingListing'],
] as const)('leads to a promotion of a %s one while it is on offer', async (kind, offer, subjectType) => {
  api.onGet(`/financial/placements/${subjectType}/${ID}`).reply(200, { data: [] });
  renderCard({ standing: 'On offer until 22 Feb.', move: null, isOnOffer: true }, kind);

  fireEvent.press(await screen.findByText(offer));

  expect(router.push).toHaveBeenCalledWith({
    pathname: '/monetization/promote',
    params: { subjectType, subjectId: ID, title: 'A bicycle' },
  });
});

it('offers no promotion of what is not on offer', async () => {
  renderCard(RAN_OUT);

  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(api.history.get).toHaveLength(0);
  expect(screen.queryByText(/ this (listing|property)$/)).toBeNull();
});

it('asks first, and sends nothing on "Not yet"', async () => {
  renderCard(RAN_OUT);

  fireEvent.press(screen.getByText('Put back on offer'));
  expect(lastAlert().title).toBe('Put this item back on offer?');
  expect(lastAlert().buttons?.map((button) => button.text)).toEqual(['Not yet', 'Put back']);

  pressInAlert('Not yet');
  // A request reaches the stand-in a moment after the press.
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(api.history.post).toHaveLength(0);
});

it('puts it back, says so once the server has, and has every list and the page read again', async () => {
  api.onPost(`/marketplace/listings/${ID}/publish`).reply(200, { data: {} });
  const invalidate = renderCard(RAN_OUT);

  fireEvent.press(screen.getByText('Put back on offer'));
  expect(mockShowToast).not.toHaveBeenCalled();
  pressInAlert('Put back');

  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
  expect(mockShowToast).toHaveBeenCalledWith({
    type: 'success',
    title: 'Back on offer',
    message: '"A bicycle" is on offer again.',
  });
  expect(invalidate).toHaveBeenCalledTimes(1);
});

it('says in the server’s words what is missing, and leads to where it is added', async () => {
  api.onPost(`/marketplace/listings/${ID}/publish`).reply(400, {
    code: 'marketplace.listing.not-publishable',
    detail: 'Before this listing can be published it still needs at least one photograph. [missing: photograph]',
  });
  renderCard({ standing: 'Only you can see this item. Publish it to put it on offer.', move: 'publish' });

  fireEvent.press(screen.getByText('Publish'));
  pressInAlert('Publish');

  await waitFor(() => expect(lastAlert().title).toBe('Not published'));
  expect(lastAlert().message).toBe('Before this listing can be published it still needs at least one photograph.');
  pressInAlert('Edit it');
  expect(onEdit).toHaveBeenCalledTimes(1);
  // The page is not stale: what is missing was missing before.
  expect(onChanged).not.toHaveBeenCalled();
});

it('reads the page again when the server says that it does not stand as shown', async () => {
  api.onPost(`/marketplace/listings/${ID}/publish`).reply(409, { detail: 'This listing has sold.' });
  renderCard(RAN_OUT);

  fireEvent.press(screen.getByText('Put back on offer'));
  pressInAlert('Put back');

  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
  expect(lastAlert()).toMatchObject({ title: 'Not put back on offer', message: 'This listing has sold.' });
  expect(mockShowToast).not.toHaveBeenCalled();
});

it('does not call a request that nobody answered a refusal, and keeps the page', async () => {
  api.onPost(`/marketplace/listings/${ID}/publish`).networkError();
  renderCard(RAN_OUT);

  fireEvent.press(screen.getByText('Put back on offer'));
  pressInAlert('Put back');

  await waitFor(() => expect(lastAlert().title).toBe('We could not reach Diaspora'));
  expect(onChanged).not.toHaveBeenCalled();
});

it('brings one back from the archive as a draft, and says so', async () => {
  api.onPost(`/housing/listings/${ID}/restore`).reply(200, { data: {} });
  renderCard({ standing: 'This home is in your archive. Only you can see it.', move: 'restore' }, 'Housing');

  fireEvent.press(screen.getByText('Restore'));
  expect(lastAlert().message).toBe('"A bicycle" comes back as a draft that only you can see. Look it over, then publish it.');
  pressInAlert('Restore');

  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
  expect(mockShowToast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Restored' }));
});
