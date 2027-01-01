/**
 * Where an owner's listing or home stands, and what its page offers to do about it (24 Dec 2026).
 *
 * Both could be published only as the last step of creating them. A listing that ran out after its 60 days, a home
 * whose tenants had left and anything restored from the archive could not be shown to anybody again.
 */
import MockAdapter from 'axios-mock-adapter';

import { gotNoAnswer, homeOffer, listingOffer, moveWords, sendOfferMove } from '@/lib/domain/back-on-offer';
import { apiClient } from '@/lib/transport/apiClient';
import type { HousingListing } from '@/types/housing';
import type { MarketplaceListing } from '@/types/marketplace';

const NOW = new Date(2026, 11, 24, 10);
/** Midday, so that no time zone moves the day. */
const on = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12).toISOString();

const listing = (overrides: Partial<MarketplaceListing>) =>
  ({ status: 'Active', expiresAt: on(2027, 2, 22), inventory: null, moderationState: 'Clear', ...overrides }) as MarketplaceListing;
const home = (overrides: Partial<HousingListing>) =>
  ({ status: 'Available', availability: { totalUnits: 1 }, moderationState: 'Clear', ...overrides }) as HousingListing;

describe('a listing', () => {
  it('on offer says until when, and has nothing to press', () => {
    expect(listingOffer(listing({}), NOW)).toEqual({
      standing: 'On offer until 22 Feb 2027.',
      move: null,
      isOnOffer: true,
    });
    expect(listingOffer(listing({ expiresAt: null }), NOW)).toEqual({
      standing: 'On offer until you remove it.',
      move: null,
      isOnOffer: true,
    });
    expect(listingOffer(listing({ status: 'Reserved' }), NOW)).toEqual({
      standing: 'Held for a buyer, and shown until 22 Feb 2027.',
      move: null,
      isOnOffer: true,
    });
  });

  it('can be promoted only while it is on offer', () => {
    const isOnOffer = (overrides: Partial<MarketplaceListing>) => Boolean(listingOffer(listing(overrides), NOW).isOnOffer);

    expect(isOnOffer({ moderationState: 'Flagged' })).toBe(true);
    for (const status of ['Draft', 'Published', 'Expired', 'Archived', 'Sold'] as const) {
      expect(isOnOffer({ status })).toBe(false);
    }
    expect(isOnOffer({ moderationState: 'Hidden' })).toBe(false);
    expect(isOnOffer({ status: 'Paused' as never })).toBe(false);
    expect(isOnOffer({ intent: 'Wanted' })).toBe(false);
  });

  it('that ran out can be put back, whether or not the server has noticed the date', () => {
    const ranOut = { standing: 'It was on offer until 3 Dec.', move: 'putBack' };
    expect(listingOffer(listing({ status: 'Expired', expiresAt: on(2026, 12, 3) }), NOW)).toEqual(ranOut);
    expect(listingOffer(listing({ status: 'Active', expiresAt: on(2026, 12, 3) }), NOW)).toEqual(ranOut);
    expect(listingOffer(listing({ status: 'Reserved', expiresAt: on(2026, 12, 3) }), NOW)).toEqual(ranOut);
  });

  it('that ran out while it was held for a buyer says that it still is', () => {
    const held = { quantity: 1, available: 0, reserved: 1, sold: 0, isTracked: true };
    const ranOut = (inventory: MarketplaceListing['inventory']) =>
      listingOffer(listing({ status: 'Expired', expiresAt: on(2026, 12, 3), inventory }), NOW);

    expect(ranOut(held).note).toBe('It is still held for a buyer.');
    // Another one is free, or nobody counts them.
    expect(ranOut({ ...held, quantity: 2, available: 1 }).note).toBeUndefined();
    expect(ranOut({ ...held, isTracked: false }).note).toBeUndefined();
  });

  it('that was never published can be, and one in the archive comes back as a draft first', () => {
    expect(listingOffer(listing({ status: 'Draft', expiresAt: null }), NOW).move).toBe('publish');
    expect(listingOffer(listing({ status: 'Published' }), NOW).move).toBe('publish');
    expect(listingOffer(listing({ status: 'Archived', expiresAt: on(2026, 12, 3) }), NOW).move).toBe('restore');
  });

  it('that has sold stays sold, also in the archive and as the draft it comes back as', () => {
    const lastOne = { quantity: 2, sold: 2, isTracked: true };
    for (const sold of [
      listing({ status: 'Sold' }),
      listing({ status: 'Archived', inventory: lastOne }),
      listing({ status: 'Draft', inventory: lastOne }),
    ]) {
      expect(listingOffer(sold, NOW)).toEqual({
        standing: 'This item has sold. To sell another one, list it as a new item.',
        move: null,
      });
    }
    // Some are left, or nobody counts them.
    expect(listingOffer(listing({ status: 'Expired', inventory: { ...lastOne, sold: 1 } }), NOW).move).toBe('putBack');
    expect(listingOffer(listing({ status: 'Expired', inventory: { ...lastOne, isTracked: false } }), NOW).move).toBe('putBack');
  });

  it('that our team has hidden offers nothing, and one they are only looking at stands as it is', () => {
    expect(listingOffer(listing({ status: 'Expired', moderationState: 'Hidden' }), NOW)).toEqual({
      standing: 'Our team has hidden this item, so nobody else can see it for now.',
      move: null,
    });
    expect(listingOffer(listing({ moderationState: 'Suspended' }), NOW).move).toBeNull();
    expect(listingOffer(listing({ moderationState: 'Flagged' }), NOW).standing).toBe('On offer until 22 Feb 2027.');
  });

  it('in a state this app does not know claims nothing', () => {
    expect(listingOffer(listing({ status: 'Paused' as never, expiresAt: null }), NOW)).toEqual({
      standing: 'You listed this item on Diaspora.',
      move: null,
    });
  });
});

describe('a buying request', () => {
  const request = (overrides: Partial<MarketplaceListing>) => listingOffer(listing({ intent: 'Wanted', ...overrides }), NOW);

  it('is shown to others, and is never on offer', () => {
    expect(request({})).toEqual({ noun: 'request', standing: 'Shown until 22 Feb 2027.', move: null });
    expect(request({ expiresAt: null }).standing).toBe('Shown until you remove it.');
    expect(request({ status: 'Expired', expiresAt: on(2026, 12, 3) })).toEqual({
      noun: 'request',
      standing: 'It was shown until 3 Dec.',
      move: 'putBack',
    });
    expect(request({ status: 'Draft', expiresAt: null })).toEqual({
      noun: 'request',
      standing: 'Only you can see this request. Publish it so that others can find it.',
      move: 'publish',
    });
    expect(request({ status: 'Archived' }).standing).toBe('This request is in your archive. Only you can see it.');
  });

  it('is closed for good once one was found, also in the archive and as the draft it comes back as', () => {
    // The second is how the server kept it before 24 Dec 2026.
    for (const inventory of [
      { quantity: 1, sold: 1, isTracked: true },
      { quantity: 0, sold: 1, isTracked: false },
    ]) {
      for (const status of ['Sold', 'Archived', 'Draft'] as const) {
        expect(request({ status, inventory })).toEqual({
          noun: 'request',
          standing:
            'You found what you were looking for, so this request is closed. To look for something else, post a new request.',
          move: null,
        });
      }
    }
  });
});

describe('a home', () => {
  it('can be promoted only while it is on offer', () => {
    const isOnOffer = (overrides: Partial<HousingListing>) => Boolean(homeOffer(home(overrides), NOW).isOnOffer);

    for (const status of ['Available', 'Active', 'Published', 'Reserved'] as const) {
      expect(isOnOffer({ status })).toBe(true);
    }
    for (const status of ['Draft', 'Occupied', 'Unavailable', 'Archived'] as const) {
      expect(isOnOffer({ status })).toBe(false);
    }
    expect(isOnOffer({ moderationState: 'Suspended' })).toBe(false);
    expect(isOnOffer({ availability: { totalUnits: 1, availableUntil: '2026-12-03' } } as never)).toBe(false);
  });

  it('on offer says until when, and has nothing to press', () => {
    const until = { totalUnits: 1, availableUntil: '2027-03-31' };
    expect(homeOffer(home({ availability: until }), NOW)).toEqual({
      standing: 'On offer until 31 Mar 2027.',
      move: null,
      isOnOffer: true,
    });
    expect(homeOffer(home({}), NOW)).toEqual({
      standing: 'On offer until you mark it as rented or remove it.',
      move: null,
      isOnOffer: true,
    });
    expect(homeOffer(home({ status: 'Reserved', availability: until }), NOW).standing).toBe(
      'Somebody has asked for it. It is shown until 31 Mar 2027.'
    );
  });

  it('that is let can be put back, and says what that does to its units', () => {
    expect(homeOffer(home({ status: 'Occupied' }), NOW)).toEqual({
      standing: 'This home is let, so nobody can ask for it.',
      move: 'putBack',
      note: 'Do this when your tenants are leaving.',
    });
    expect(homeOffer(home({ status: 'Occupied', availability: { totalUnits: 3 } }), NOW).note).toBe(
      'Do this when your tenants are leaving: all 3 units are free again.'
    );
  });

  it('that is still let says what publishing it does to its units, however it went off', () => {
    const let3 = { totalUnits: 3, availableUnits: 0, reservedUnits: 0, occupiedUnits: 3 };
    for (const off of [
      home({ status: 'Draft', availability: let3 }),
      home({ status: 'Unavailable', availability: let3 }),
      home({ status: 'Published', availability: { ...let3, availableUntil: '2026-12-01' } }),
    ]) {
      expect(homeOffer(off, NOW).note).toBe('Do this when your tenants are leaving: all 3 units are free again.');
    }
    expect(homeOffer(home({ status: 'Draft', availability: { ...let3, occupiedUnits: 2, availableUnits: 1 } }), NOW).note).toBeUndefined();
  });

  it('that somebody has asked for is still asked for when it comes back', () => {
    const asked = { totalUnits: 1, availableUnits: 0, reservedUnits: 1, occupiedUnits: 0 };
    expect(homeOffer(home({ status: 'Unavailable', availability: asked }), NOW).note).toBe('Somebody has already asked for it.');
  });

  it('that is off the market or past its last day can be put back', () => {
    const past = { totalUnits: 1, availableUntil: '2026-12-01' };
    expect(homeOffer(home({ status: 'Unavailable' }), NOW).move).toBe('putBack');
    for (const status of ['Available', 'Published', 'Reserved'] as const) {
      expect(homeOffer(home({ status, availability: past }), NOW)).toEqual({
        standing: 'It was on offer until 1 Dec.',
        move: 'putBack',
      });
    }
  });

  it('that was never published can be, one in the archive is restored, and one our team has hidden waits', () => {
    expect(homeOffer(home({ status: 'Draft' }), NOW).move).toBe('publish');
    expect(homeOffer(home({ status: 'Archived' }), NOW).move).toBe('restore');
    expect(homeOffer(home({ status: 'Occupied', moderationState: 'Hidden' }), NOW).move).toBeNull();
  });
});

describe('the words before and after', () => {
  it('say what is kept, and what putting a let home back means', () => {
    const words = moveWords('putBack', 'Housing', 'Two rooms in Rose Hill', 'Do this when your tenants are leaving.');
    expect(words.question).toBe('Put this home back on offer?');
    expect(words.message).toBe(
      'Everyone on Diaspora will be able to see "Two rooms in Rose Hill" again. Everybody who saved it still has it. Do this when your tenants are leaving.'
    );
    expect(moveWords('putBack', 'Marketplace', 'A bicycle').message).toContain('Its offers are kept, and everybody who saved it still has it.');
    // A home that was let, archived and restored is published like a new one.
    expect(moveWords('publish', 'Housing', 'Two rooms in Rose Hill', 'Do this when your tenants are leaving.').message).toBe(
      'Everyone on Diaspora will be able to see "Two rooms in Rose Hill". Do this when your tenants are leaving.'
    );
  });

  it('do not put a request on offer, and speak of no offers on it', () => {
    const words = (['publish', 'putBack', 'restore'] as const).map((move) =>
      moveWords(move, 'Marketplace', 'A bicycle', undefined, 'request')
    );

    expect(words.map(({ question }) => question)).toEqual([
      'Publish this request?',
      'Show this request again?',
      'Restore this request?',
    ]);
    expect(words[1].message).toBe(
      'Everyone on Diaspora will be able to see "A bicycle" again. Everybody who saved it still has it.'
    );
    expect(JSON.stringify(words)).not.toMatch(/offer|item/i);
  });

  it('keep the buttons of the question short enough for a narrow phone', () => {
    for (const move of ['publish', 'putBack', 'restore'] as const) {
      for (const noun of ['item', 'request'] as const) {
        expect(moveWords(move, 'Marketplace', 'A bicycle', undefined, noun).confirm.length).toBeLessThanOrEqual(8);
      }
    }
  });
});

describe('sending it', () => {
  const ID = '01a13a4e-b829-79a1-9800-8fe91eed58d1';
  let api: MockAdapter;
  beforeEach(() => {
    api = new MockAdapter(apiClient);
  });
  afterEach(() => api.restore());

  it.each([
    ['publish', 'Marketplace', `/marketplace/listings/${ID}/publish`],
    ['putBack', 'Marketplace', `/marketplace/listings/${ID}/publish`],
    ['restore', 'Marketplace', `/marketplace/listings/${ID}/restore`],
    ['publish', 'Housing', `/housing/listings/${ID}/publish`],
    ['putBack', 'Housing', `/housing/listings/${ID}/publish`],
    ['restore', 'Housing', `/housing/listings/${ID}/restore`],
  ] as const)('%s for %s goes to %s', async (move, kind, url) => {
    api.onPost(url).reply(200, { data: {} });

    await expect(sendOfferMove(move, kind, ID)).resolves.toEqual({ outcome: 'done' });
    expect(api.history.post.map((request) => request.url)).toEqual([url]);
  });

  it('gives a refusal its own words and status, and tells no answer from a no', async () => {
    api.onPost(`/marketplace/listings/${ID}/publish`).replyOnce(409, { detail: 'This listing has sold.' });
    await expect(sendOfferMove('putBack', 'Marketplace', ID)).resolves.toEqual({
      outcome: 'refused',
      reason: 'This listing has sold.',
      status: 409,
    });

    api.onPost(`/marketplace/listings/${ID}/publish`).replyOnce(409, {});
    await expect(sendOfferMove('putBack', 'Marketplace', ID)).resolves.toMatchObject({
      reason: 'Nothing was changed. Try again in a moment.',
    });

    api.onPost(`/marketplace/listings/${ID}/publish`).networkError();
    await expect(sendOfferMove('putBack', 'Marketplace', ID)).resolves.toMatchObject({ outcome: 'refused', status: 0 });

    expect([0, 500, 503].every(gotNoAnswer)).toBe(true);
    expect([400, 403, 404, 409].some(gotNoAnswer)).toBe(false);
  });
});
