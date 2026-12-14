/**
 * A listing page says what the listing read sends (13 Dec 2026).
 *
 * The page read `listingType`, `propertyType` and `viewCount`, which the read
 * never sends, and printed furnishing and lease as their keys. On a phone the
 * type chip said "·", the views chip "VIEWS", and the facts "FullyEquipped" and
 * "Lease: LongTerm". The read sends `accommodationTypeName`, `stayPolicy` and
 * `engagement.viewCount`; furnishing and lease have the words the listing form
 * offered, from `GET /housing/listing-options`.
 */
import MockAdapter from 'axios-mock-adapter';
import {
  fetchHousingListingDetail,
  toHousingListingDetail,
  type HousingListingOptions,
  type HousingListingWire,
} from '@/lib/api/housing-listings-api';
import { toHousingCardListing } from '@/lib/platform/housing-cards';
import { readableEnumKey } from '@/lib/platform/readable-key';
import { apiClient } from '@/lib/transport/apiClient';
import { withoutComments } from './support/source-text';

/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs') as { readFileSync(p: string, e: string): string };
const path = require('path') as { join(...s: string[]): string };

/** "3 bedroom duplex for rent", as the server sent it on 14 Oct 2026. */
const LIVE = require('../../app/__tests__/fixtures-housing-detail-live.json') as { data: HousingListingWire };

/** `GET /housing/listing-options`, as the server answered it on 13 Dec 2026. */
const CATALOGUE: HousingListingOptions = {
  furnishing: [
    { key: 'Unfurnished', label: 'Unfurnished' },
    { key: 'PartlyFurnished', label: 'Partly furnished' },
    { key: 'Furnished', label: 'Furnished' },
    { key: 'FullyEquipped', label: 'Fully equipped' },
  ],
  leaseTypes: [
    { key: 'Nightly', label: 'Nightly' },
    { key: 'Weekly', label: 'Weekly' },
    { key: 'MonthToMonth', label: 'Month to month' },
    { key: 'FixedTerm', label: 'Fixed term' },
    { key: 'ShortTerm', label: 'Short term' },
    { key: 'LongTerm', label: 'Long term' },
    { key: 'AcademicYear', label: 'Academic year' },
    { key: 'Corporate', label: 'Corporate' },
  ],
};

const home = (overrides: Partial<HousingListingWire> = {}): HousingListingWire => ({ ...LIVE.data, ...overrides });

describe('the listing page, from the listing read', () => {
  it('names the kind of home and how it is let, as its card does', () => {
    const page = toHousingListingDetail(home());
    const card = toHousingCardListing(home() as never);

    expect(page.listingType).toBe('Duplex');
    expect(page.propertyType).toBe('Rent');
    expect([page.listingType, page.propertyType]).toEqual([card.listingType, card.propertyType]);
  });

  it('says a shared home is shared', () => {
    expect(toHousingListingDetail(home({ stayPolicy: { isSharedAccommodation: true } })).propertyType).toBe('Share');
  });

  it('reads the type from its key when it comes without a name', () => {
    const page = toHousingListingDetail(home({ accommodationTypeName: null, accommodationTypeKey: 'family-house' }));

    expect(page.listingType).toBe('Family house');
  });

  it('counts the views the server counted', () => {
    expect(toHousingListingDetail(home()).viewCount).toBe(0);
    expect(toHousingListingDetail(home({ engagement: { viewCount: 3 } })).viewCount).toBe(3);
  });

  it('shows furnishing and lease in the words the form offered', () => {
    const page = toHousingListingDetail(home(), CATALOGUE);

    expect(page.furnished).toBe('Fully equipped');
    expect(page.leaseDuration).toBe('Long term');
  });

  it("takes the catalogue's label over the key's reading", () => {
    const page = toHousingListingDetail(home(), {
      furnishing: [{ key: 'FullyEquipped', label: 'Fully equipped, with appliances' }],
      leaseTypes: [{ key: 'LongTerm', label: 'Long-term let' }],
    });

    expect(page.furnished).toBe('Fully equipped, with appliances');
    expect(page.leaseDuration).toBe('Long-term let');
  });

  it('reads the keys as words when the catalogue was not read', () => {
    const page = toHousingListingDetail(home());

    expect(page.furnished).toBe('Fully equipped');
    expect(page.leaseDuration).toBe('Long term');
  });

  it("drops the server's own null lease, and shows no furnishing it was not given", () => {
    const page = toHousingListingDetail(home({ leaseType: 'Unspecified', furnishedStatus: null }), CATALOGUE);

    expect(page.leaseDuration).toBeUndefined();
    expect(page.furnished).toBeUndefined();
  });
});

describe('readableEnumKey', () => {
  it.each([...CATALOGUE.furnishing, ...CATALOGUE.leaseTypes].map((choice) => [choice.key, choice.label]))(
    'reads %s as the catalogue says it, "%s"',
    (key, label) => {
      expect(readableEnumKey(key)).toBe(label);
    }
  );

  it('reads nothing as nothing', () => {
    expect(readableEnumKey(null)).toBe('');
    expect(readableEnumKey('')).toBe('');
  });
});

describe('fetchHousingListingDetail', () => {
  let api: MockAdapter;
  beforeEach(() => {
    api = new MockAdapter(apiClient);
    api.onGet(/\/housing\/listings\/[^/]+$/).reply(200, LIVE);
  });
  afterEach(() => api.restore());

  it('reads the catalogue beside the listing, for its words', async () => {
    api.onGet(/\/housing\/listing-options$/).reply(200, {
      data: { furnishing: [{ key: 'FullyEquipped', label: 'Fully equipped, with appliances' }], leaseTypes: [] },
    });

    const page = await fetchHousingListingDetail('3-bedroom-duplex');

    expect(page.furnished).toBe('Fully equipped, with appliances');
    expect(page.leaseDuration).toBe('Long term');
  });

  it('still reads the listing when the catalogue does not answer', async () => {
    api.onGet(/\/housing\/listing-options$/).reply(500);

    const page = await fetchHousingListingDetail('3-bedroom-duplex');

    expect(page.title).toBe('3 bedroom duplex for rent');
    expect(page.furnished).toBe('Fully equipped');
  });
});

describe('the payment review', () => {
  const SCREEN = withoutComments(fs.readFileSync(path.join(process.cwd(), 'src', 'app', 'housing', '[id].tsx'), 'utf8'));

  it('lists a lease only when the listing has one', () => {
    // `String(undefined)` put "Lease: undefined" in front of a member about to pay a deposit.
    expect(SCREEN).not.toContain('String(listing.leaseDuration)');
    expect(SCREEN).toContain("...(listing.leaseDuration ? [{ label: 'Lease', value: listing.leaseDuration }] : [])");
  });
});
