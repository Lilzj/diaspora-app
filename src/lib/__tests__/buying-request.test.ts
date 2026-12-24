/**
 * What is said about a buying request (24 Dec 2026).
 *
 * It is listed like an item for sale, and it was read like one: its budget was a price, and whoever posted it was a
 * seller whose item had sold once they had found what they were looking for. Each case has the same listing for sale
 * beside it, which reads as it did.
 */
import { toMarketplaceListing } from '@/lib/api/marketplace-listings-api';
import { isPurchasable, listingPriceLine, toListing, type ListingWire } from '@/lib/api/marketplace-wire';
import {
  listingConditionLine,
  listingIntentWords,
  listingOwnerRole,
  listingStatusWords,
} from '@/lib/domain/buying-request';
import { marketplaceMarker } from '@/lib/maps/markers';
import type { MarketplaceListingCardResponse } from '@/types/marketplace';

const REQUEST: MarketplaceListingCardResponse = {
  listingId: '01a13a4e-b829-79a1-9800-8fe91eed58d1',
  title: 'A bicycle for a child of four',
  listingType: 'Wanted',
  categoryKey: 'bicycles',
  condition: 'Good',
  status: 'Active',
  price: { isDisclosed: true, amount: 2000, currency: 'MUR', isNegotiable: false, isFree: false },
  location: { countryCode: 'MU', regionName: 'Plaines Wilhems', cityName: 'Rose Hill', latitude: -20.24, longitude: 57.47 },
  seller: { sellerId: 'seller-1', displayName: 'Aisha Okonkwo', isVerified: false },
  offersDelivery: false,
  offersShipping: false,
};
const FOR_SALE: MarketplaceListingCardResponse = { ...REQUEST, listingType: 'FixedPrice' };

/** As a list draws it, and as its page does. The two have names of their own for a request. */
const drawn = (card: MarketplaceListingCardResponse, change: Partial<MarketplaceListingCardResponse> = {}) =>
  [toMarketplaceListing({ ...card, ...change }), toListing({ ...card, ...change } as ListingWire)];

const priced = (amount: number | null) => ({
  price: { isDisclosed: amount !== null, amount, currency: 'MUR', isNegotiable: false, isFree: amount === 0 },
});

it('its amount is the most its owner would pay', () => {
  const lines = (card: MarketplaceListingCardResponse, amount: number | null) =>
    drawn(card, priced(amount)).map((listing) => listingPriceLine(listing));

  expect(lines(REQUEST, 2000)).toEqual(['Up to Rs 2000', 'Up to Rs 2000']);
  expect(lines(FOR_SALE, 2000)).toEqual(['Rs 2000', 'Rs 2000']);

  expect(lines(REQUEST, null)).toEqual(['No budget given', 'No budget given']);
  expect(lines(FOR_SALE, null)).toEqual(['Price on request', 'Price on request']);

  // A zero typed as a budget gives nothing away.
  expect(lines(REQUEST, 0)).toEqual(['No budget given', 'No budget given']);
  expect(drawn(REQUEST, priced(0)).map((listing) => listingIntentWords(listing.intent))).toEqual([
    'Buying request',
    'Buying request',
  ]);
});

it('nobody is asked to pay for it', () => {
  expect(drawn(REQUEST).map((listing) => isPurchasable(listing))).toEqual([false, false]);
  expect(drawn(FOR_SALE).map((listing) => isPurchasable(listing))).toEqual([true, true]);
});

it('its condition is the least its owner would take', () => {
  const lines = (card: MarketplaceListingCardResponse) =>
    ['New', 'LikeNew', 'Excellent', 'Good', 'ForParts', 'NotApplicable'].map((condition) =>
      drawn(card, { condition }).map((listing) => listingConditionLine(listing))
    );

  expect(lines(REQUEST)).toEqual([
    ['New', 'New'],
    ['Like new or better', 'Like new or better'],
    ['Very good or better', 'Very good or better'],
    ['Good or better', 'Good or better'],
    ['Any condition', 'Any condition'],
    ['', ''],
  ]);
  // In the words of the form. A card printed "LikeNew".
  expect(lines(FOR_SALE).map(([line]) => line)).toEqual([
    'New',
    'Like new',
    'Very good',
    'Good',
    'For parts or repair',
    '',
  ]);
});

it('whoever posted it is a buyer, and it is closed once they have found one', () => {
  expect(drawn(REQUEST).map((listing) => listingOwnerRole(listing.intent))).toEqual(['buyer', 'buyer']);
  expect(drawn(FOR_SALE).map((listing) => listingOwnerRole(listing.intent))).toEqual(['seller', 'seller']);

  const words = (card: MarketplaceListingCardResponse, status: string) =>
    drawn(card, { status }).map((listing) => listingStatusWords(listing.status, listing.intent));
  expect(words(REQUEST, 'Sold')).toEqual(['Closed', 'Closed']);
  expect(words(REQUEST, 'Active')).toEqual(['Active', 'Active']);
  expect(words(FOR_SALE, 'Sold')).toEqual(['Sold', 'Sold']);
});

it('its pin on the map says so too', () => {
  const pin = (card: MarketplaceListingCardResponse, amount: number | null) => {
    const marker = marketplaceMarker(toMarketplaceListing({ ...card, ...priced(amount) }));
    return [marker?.badge, marker?.accessibilityLabel];
  };

  expect(pin(REQUEST, 2000)).toEqual([
    'Up to Rs 2.0k',
    'A bicycle for a child of four, buying request, up to Rs 2.0k, condition Good or better, around Plaines Wilhems. Approximate location.',
  ]);
  expect(pin(FOR_SALE, 2000)).toEqual([
    'Rs 2.0k',
    'A bicycle for a child of four, Rs 2.0k, condition Good, collect from around Plaines Wilhems. Approximate location.',
  ]);
  expect(pin(REQUEST, null)[0]).toBeUndefined();
  expect(pin(REQUEST, 0)[0]).toBeUndefined();
});
