/**
 * A buying request on the real screens (24 Dec 2026): in a list, on its page for a visitor and for its owner, and in
 * its editor. All of them spoke of an item, its price and its seller. The same listing for sale is the other half of
 * each check.
 */
import React from 'react';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import MockAdapter from 'axios-mock-adapter';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { MarketplaceCard } from '@/components/MarketplaceCard';
import { RecommendationCard } from '@/components/RecommendationCard';
import { useMapPins } from '@/components/screens/discover/useMapPins';
import { ThemeProvider } from '@/design-system';
import { toMarketplaceListing } from '@/lib/api/marketplace-listings-api';
import { apiClient } from '@/lib/transport/apiClient';
import { ConversationHub } from '@/lib/transport/conversation-hub';
import { useAuthStore } from '@/store/auth';
import type { MarketplaceListingCardResponse } from '@/types/marketplace';
import type { Recommendation } from '@/types/recommendations';

const mockId = '01a13a4e-b829-79a1-9800-8fe91eed58d1';
const OWNER = '01a13a4e-0000-79a1-9800-8fe91eed58d2';

jest.mock('expo-router', () => ({
  useFocusEffect: jest.fn(),
  Link: ({ children }: { children: unknown }) => children,
  useLocalSearchParams: () => ({ id: mockId }),
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
}));
jest.mock('@/providers/notification-provider', () => ({
  ...jest.requireActual('@/providers/notification-provider'),
  useNotification: () => ({ showAlert: jest.fn(), showToast: jest.fn() }),
}));
jest.mock('@/hooks/usePullToRefresh', () => ({
  useRefreshControl: () => undefined,
  useEffectRefresh: () => ({ nonce: 0, refreshControl: undefined }),
}));

/* eslint-disable import/first */
import MarketplaceDetail from '../marketplace/[id]';
import EditListing from '../marketplace/edit/[id]';
/* eslint-enable import/first */

// Each page is drawn whole through its real hooks, which outlasts five seconds on a cold run.
jest.setTimeout(60000);
const PATIENT = { timeout: 20000 };

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

const LISTING = {
  listingId: mockId,
  title: 'A bicycle for a child of four',
  description: 'With training wheels, if you have them.',
  categoryKey: 'bicycles',
  condition: 'Good',
  status: 'Active',
  // Open to offers, as the editor could make either of them.
  price: { isDisclosed: true, amount: 2000, currency: 'MUR', isNegotiable: true, minimumOffer: 1800, isFree: false },
  location: { countryCode: 'MU', cityName: 'Port Louis', displayName: 'Port Louis' },
  media: [],
  seller: { sellerId: 'seller-1', ownerUserId: OWNER, displayName: 'Aline Ramgoolam', sellerType: 'Member', memberSince: new Date().toISOString() },
  moderationState: 'Clear',
};
const REQUEST = { ...LISTING, listingType: 'Wanted' };
const FOR_SALE = { ...LISTING, listingType: 'FixedPrice' };

let api: MockAdapter;

function draw(node: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>{node}</ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

function serve(listing: object) {
  api.onGet(`/marketplace/listings/${mockId}`).reply(200, { data: listing });
  // These two answer with a plain list, and everything else with a page of one.
  api.onGet(/\/financial\/currencies$/).reply(200, { data: [] });
  api.onGet(/\/placements\/[^/]+\/[^/]+$/).reply(200, { data: [] });
  api.onAny().reply(200, { data: { items: [] } });
}

const isThere = (words: string | RegExp) => screen.queryAllByText(words).length > 0;

beforeEach(() => {
  jest.clearAllMocks();
  api = new MockAdapter(apiClient);
  useAuthStore.setState({ user: { userId: 'somebody-else', residenceCountry: 'MU' } as never });
});
afterEach(() => {
  api.restore();
  useAuthStore.setState({ user: null });
});

describe('in a list', () => {
  it.each(['list', 'grid', 'featured'] as const)('its card (%s) reads as a request', (variant) => {
    draw(<MarketplaceCard listing={REQUEST as MarketplaceListingCardResponse} variant={variant} />);

    expect(isThere('Buying')).toBe(true);
    expect(isThere('Up to Rs 2000')).toBe(true);
    // The featured card has no room for a condition.
    expect(isThere(/^Good or better · /)).toBe(variant !== 'featured');
    expect(isThere(/OBO|Nego/)).toBe(false);
  });

  it.each([
    ['Wanted', 2000, 'Up to 2000 MUR'],
    ['Wanted', 0, undefined],
    ['FixedPrice', 2000, '2000 MUR'],
  ])('the pin of a %s listing for %s says "%s" on the small map', (listingType, amount, says) => {
    serve(REQUEST);
    const shown = toMarketplaceListing({
      ...LISTING,
      listingType,
      price: { ...LISTING.price, amount },
      location: { ...LISTING.location, latitude: -20.16, longitude: 57.5 },
    } as MarketplaceListingCardResponse);
    const lists = { filteredListings: [], filteredJobs: [], displayedHousingListings: [], displayedMarketplaceListings: [shown] };
    const client = new QueryClient();
    const { result } = renderHook(() => useMapPins({ activeTab: 'Marketplace' } as never, lists as never), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });

    expect(result.current.mapPins.map((pin) => pin.priceText)).toEqual([says]);
  });

  it('a suggestion does not call it something for sale, because it does not know', () => {
    draw(
      <RecommendationCard
        item={{
          targetType: 'MarketplaceListing',
          targetId: mockId,
          title: LISTING.title,
          location: {},
          reason: { text: 'New near you' },
        } as unknown as Recommendation}
        onOpen={jest.fn()}
      />
    );

    expect(screen.getByLabelText(`Marketplace: ${LISTING.title}`)).toBeTruthy();
  });
});

describe('on its page', () => {
  // What the chat is about keeps "Seller: " to the letter: the server looks for it when that member erases their
  // account, to take the name out. A request names nobody there.
  const HOW_THEY_READ = [
    [REQUEST, 'buyer', 'Buying request · Port Louis', ['Buying request', 'Up to Rs 2000', 'Good or better', 'Buyer profile', 'New buyer', 'No photos of this request']],
    [FOR_SALE, 'seller', 'Seller: Aline Ramgoolam · Port Louis', ['Selling', 'Rs 2000', 'Good', 'Seller profile', 'New seller', 'No photos of this item', 'NEGOTIABLE']],
  ] as const;

  it.each(HOW_THEY_READ)('a visitor reads what it is (%#)', async (listing, role, chatIsAbout, words) => {
    const opened = jest.spyOn(ConversationHub, 'openOrCreateConversation').mockResolvedValue(undefined as never);
    serve(listing);
    draw(<MarketplaceDetail />);

    fireEvent.press(await screen.findByText(`Message ${role}`, {}, PATIENT));
    await waitFor(() => expect(opened).toHaveBeenCalled());
    expect(opened.mock.calls[0][0]).toMatchObject({ entitySubtitle: chatIsAbout, entityPrice: words[1] });

    expect(words.filter((word) => !isThere(word))).toEqual([]);
    expect(isThere(/^Pay /)).toBe(listing === FOR_SALE);
    expect(isThere(/seller|negotiable/i)).toBe(listing === FOR_SALE);
  });

  it.each([
    [REQUEST, 'Closed', 'You found what you were looking for, so this request is closed. To look for something else, post a new request.'],
    [FOR_SALE, 'Sold', 'This item has sold. To sell another one, list it as a new item.'],
  ])('its owner reads why it is over (%#)', async (listing, status, standing) => {
    useAuthStore.setState({ user: { userId: OWNER, residenceCountry: 'MU' } as never });
    serve({
      ...listing,
      status: 'Sold',
      inventory: { quantity: 1, available: 0, reserved: 0, sold: 1, isTracked: true },
      canManage: true,
    });
    draw(<MarketplaceDetail />);

    expect(await screen.findByText(standing, {}, PATIENT)).toBeTruthy();
    expect(isThere(status)).toBe(true);
    expect(isThere(/\bsold\b/i)).toBe(listing === FOR_SALE);
  });
});

it.each([
  [REQUEST, 'Budget (MUR)', false],
  [FOR_SALE, 'Price (MUR)', true],
])('its editor asks for no offers, which nobody can make (%#)', async (listing, amount, takesOffers) => {
  useAuthStore.setState({ user: { userId: OWNER, residenceCountry: 'MU' } as never });
  serve({ ...listing, canManage: true });
  draw(<EditListing />);

  expect(await screen.findByText(amount, {}, PATIENT)).toBeTruthy();
  await act(async () => {});
  expect(isThere('Open to offers')).toBe(takesOffers);
  expect(isThere('Condition you would accept')).toBe(!takesOffers);

  // Below the lowest offer it once held, which the owner of a request can neither see nor change.
  fireEvent.changeText(screen.getByDisplayValue('2000'), '1500');
  expect(isThere(/a lowest offer no higher than the price/)).toBe(takesOffers);
});
