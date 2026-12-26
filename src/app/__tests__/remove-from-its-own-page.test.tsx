/**
 * An owner takes something off Diaspora from its own page — 24 Dec 2026.
 *
 * The pages of a home, an item for sale and a guide said "Removed" and closed, whatever the server had answered. Their
 * owner left believing it, and everybody else could still open the page and write to them about it. An event's page
 * had it the other way round: the server removed the event, and its organiser read that it could not be. "Removed" is
 * said of whatever the server has removed, and of nothing else. A refusal is read in the server's own words, and a
 * request that nobody answered as one that may have gone through.
 *
 * The real pages; only the network is stubbed.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import { router } from 'expo-router';
import { apiClient } from '@/lib/transport/apiClient';
import { ME, Surroundings, newClient, refusal, resetSession, signIn } from './support/community-life';

const mockId = '01a13a4e-b829-79a1-9800-8fe91eed58d1';

jest.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
  useLocalSearchParams: () => ({ id: mockId }),
  Link: () => null,
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));

// It asks the navigator whether the page is in front, and there is no navigator here.
jest.mock('@/components/layout/FocusedStatusBar', () => ({ FocusedStatusBar: () => null }));

/* eslint-disable import/first */
import EventDetailScreen from '../community-life/event/[id]';
import GuideReaderScreen from '../guide/[id]';
import HousingDetailScreen from '../housing/[id]';
import JobDetailScreen from '../job/[id]';
import MarketplaceDetailScreen from '../marketplace/[id]';
import UpdateDetailScreen from '../update/[id]';
/* eslint-enable import/first */

// The first render loads a whole screen through real hooks.
jest.setTimeout(60_000);
const PATIENT = { timeout: 20_000 };

const LIVE = require('./fixtures-housing-detail-live.json') as { data: { landlord: object } };
const home = { ...LIVE.data, landlord: { ...LIVE.data.landlord, ownerUserId: ME } };

const listing = {
  listingId: mockId,
  title: 'Hand-woven baskets',
  description: 'Three nested baskets made by a co-operative.',
  categoryKey: 'furniture',
  listingType: 'FixedPrice',
  condition: 'New',
  status: 'Active',
  price: { isDisclosed: true, amount: 1200, currency: 'MUR', isNegotiable: true, isFree: false },
  inventory: { quantity: 3, available: 3, sold: 0, isTracked: true },
  location: { countryCode: 'MU', cityName: 'Port Louis', displayName: 'Port Louis' },
  media: [],
  seller: { sellerId: 'seller-1', ownerUserId: ME, displayName: 'Aline Ramgoolam', sellerType: 'Member' },
};

const guide = {
  guideId: mockId,
  title: 'Renewing a passport in Abuja',
  categoryKey: 'immigration',
  language: 'en',
  status: 'Published',
  visibility: 'Public',
  publishedAt: '2026-12-01T09:00:00.000Z',
  createdAt: '2026-12-01T08:00:00.000Z',
  countryCode: 'NG',
  difficulty: 'Beginner',
  readingTimeMinutes: 1,
  currentVersion: 1,
  authorId: ME,
  author: null,
  sections: [],
  tags: [],
  mediaReferences: [],
  providers: [],
  trustMark: { state: 'None', badge: null, reason: null, verifiedAt: null },
  engagement: { views: 3, uniqueViews: 3, helpfulCount: 0, notHelpfulCount: 0, bookmarkCount: 0, commentCount: 0 },
};

const event = {
  eventId: mockId,
  title: 'Tuesday drop-in',
  summary: 'Tea, and help with forms.',
  description: 'Tea, and help with forms. Everybody is welcome.',
  categoryKey: 'community-meeting',
  schedule: { startsAt: '2027-03-02T18:00:00.000Z', endsAt: '2027-03-02T20:00:00.000Z', timeZoneId: 'Europe/London' },
  location: { countryCode: 'GB', cityName: 'Leeds', displayName: 'Leeds' },
  venue: { name: 'Civic Hall', addressLine1: 'Calverley Street' },
  capacity: { maximum: 40, goingCount: 3, interestedCount: 0, waitlistCount: 0, remainingPlaces: 37, isFull: false },
  isFree: true,
  status: 'Published',
  visibility: 'Public',
  organizerUserId: ME,
  organizationId: null,
  organizationName: null,
  hostName: 'Kwame Mensah',
  isOrganizerVerified: false,
  revision: 3,
};

const update = {
  postId: mockId,
  updateId: mockId,
  author: { userId: ME, name: 'Kwame Mensah' },
  title: null,
  body: 'The office is closed on Friday.',
  description: 'The office is closed on Friday.',
  category: null,
  urgency: null,
  status: 'published',
  visibility: 'Public',
  location: { countryCode: 'GB', cityName: 'Leeds' },
  attachments: [],
  poll: null,
  reactions: { totalCount: 0, reactions: [], viewerReactions: [] },
  commentCount: 0,
  publishedAt: '2026-12-20T09:00:00.000Z',
  createdAt: '2026-12-20T09:00:00.000Z',
  canEdit: true,
};

const job = {
  jobId: mockId,
  title: 'Kitchen porter',
  summary: 'Evenings.',
  description: 'Evenings, five days a week.',
  postingMode: 'Simple',
  status: 'Open',
  employer: {
    employerId: 'employer-1',
    ownerUserId: ME,
    displayName: 'Rose Hill Kitchens',
    organizationType: 'Individual',
    companySize: 'Unspecified',
    countryCode: 'MU',
  },
  categoryKey: 'hospitality',
  jobType: 'PartTime',
  skills: [],
  responsibilities: [],
  requirements: [],
  benefits: [],
  location: { countryCode: 'MU', cityName: 'Rose Hill', displayName: 'Rose Hill' },
  workArrangement: { workplaceType: 'OnSite', isRemote: false },
  salary: { isDisclosed: false },
  vacancyCount: 2,
  remainingVacancies: 2,
  publishedAt: '2026-12-14T16:26:00.000Z',
  guides: [],
  engagement: { viewCount: 0, applicationCount: 2, saveCount: 0 },
  canManage: true,
  isOnEmployerTeam: true,
};

const NOBODY_ANSWERED = 'We could not reach Diaspora';

let api: MockAdapter;
/** What has every list read again. */
let readAgain: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  api = new MockAdapter(apiClient);
  signIn();
});

afterEach(() => {
  api.restore();
  onlineManager.setOnline(true);
  resetSession();
});

/** Opens the page of `item`, which the server keeps at `address`. */
function open(Screen: React.ComponentType, address: string, item: object) {
  api.onGet(address).reply(200, { data: item });
  const client = newClient();
  readAgain = jest.spyOn(client, 'invalidateQueries');
  render(
    <Surroundings queries={client}>
      <Screen />
    </Surroundings>
  );
}

/** Presses a button on the page, and then the answer to the question it asks. */
async function press(button: string, answer: string) {
  fireEvent.press(await screen.findByText(button, {}, PATIENT));
  fireEvent.press(within(await screen.findByTestId('alert-dialog')).getByText(answer));
}

/** Nothing says that it is gone: no word of it, no list read without it, and the page is still in front. */
async function expectStillThere() {
  // A toast is drawn a moment after it is asked for.
  await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
  expect(screen.queryByText('Removed')).not.toBeOnTheScreen();
  expect(readAgain).not.toHaveBeenCalledWith();
  expect(router.back).not.toHaveBeenCalled();
}

describe.each([
  {
    page: 'a home',
    Screen: HousingDetailScreen,
    address: `/housing/listings/${mockId}`,
    item: home,
    noun: 'listing',
    refused: [403, 'housing.listing.not-owned', 'That property belongs to somebody else.'] as const,
  },
  {
    page: 'an item for sale',
    Screen: MarketplaceDetailScreen,
    address: `/marketplace/listings/${mockId}`,
    item: listing,
    noun: 'listing',
    refused: [409, 'marketplace.listing.reserved', 'This listing is reserved for another buyer.'] as const,
  },
  {
    page: 'a guide',
    Screen: GuideReaderScreen,
    address: `/guides/${mockId}`,
    item: guide,
    noun: 'guide',
    refused: [404, 'guides.not-found', 'That guide does not exist, or you cannot see it.'] as const,
  },
  {
    page: 'an event',
    Screen: EventDetailScreen,
    address: `/community-life/events/${mockId}`,
    item: event,
    noun: 'event',
    refused: [
      409,
      'community-life.event.has-attendees',
      'People are still coming to that event. Cancel it instead, so they are told.',
    ] as const,
  },
])('the owner of $page', ({ Screen, address, item, noun, refused: [status, code, words] }) => {
  const remove = async () => {
    open(Screen, address, item);
    await press(`Remove this ${noun}`, 'Remove');
  };

  it('reads "Removed", and leaves, once the server has removed it', async () => {
    // Its answer to every removal: the envelope, with nothing in it.
    api.onDelete(address).reply(200, { data: null, meta: { requestId: 'r', correlationId: 'c', timestamp: 't' } });
    await remove();

    expect(await screen.findByText('Removed')).toBeOnTheScreen();
    expect(api.history.delete.map(({ url }) => url)).toEqual([address]);
    expect(readAgain).toHaveBeenCalledWith();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('stays, and reads why, when the server refuses', async () => {
    api.onDelete(address).reply(status, refusal(code, words));
    await remove();

    expect(await screen.findByText(`Could not remove this ${noun}`)).toBeOnTheScreen();
    expect(screen.getByText(words)).toBeOnTheScreen();
    await expectStillThere();
  });

  it('stays, and is not told that nothing was changed, when nobody answers', async () => {
    api.onDelete(address).networkError();
    await remove();

    expect(await screen.findByText(NOBODY_ANSWERED)).toBeOnTheScreen();
    expect(screen.queryByText(/Nothing was changed/)).not.toBeOnTheScreen();
    await expectStillThere();
  });
});

it('the author of an update is told at once when there is no connection, and nothing is sent later', async () => {
  const address = `/community/posts/${mockId}`;
  api.onDelete(address).networkError();
  open(UpdateDetailScreen, address, update);
  await screen.findByText('Remove this update', {}, PATIENT);

  onlineManager.setOnline(false);
  await press('Remove this update', 'Remove');

  expect(await screen.findByText(NOBODY_ANSWERED)).toBeOnTheScreen();
  await expectStillThere();

  api.onDelete(address).reply(200, { data: null });
  onlineManager.setOnline(true);
  await expectStillThere();
  expect(api.history.delete).toHaveLength(1);
});

describe('the employer of a job is not told that nothing was changed when nobody answers', () => {
  it.each([
    { what: 'closing it', button: 'Close to applications', answer: 'No longer hiring', verb: 'close' },
    { what: 'removing it', button: 'Remove from Diaspora', answer: 'Remove', verb: 'archive' },
    { what: 'a place counted as filled', button: '1 place filled', answer: '1 place filled', verb: 'places/fill' },
  ])('to $what', async ({ button, answer, verb }) => {
    const address = `/jobs/${mockId}`;
    api.onPost(`${address}/${verb}`).networkError();
    open(JobDetailScreen, address, job);
    await press(button, answer);

    expect(await screen.findByText(NOBODY_ANSWERED)).toBeOnTheScreen();
    expect(screen.queryByText('Nothing was changed')).not.toBeOnTheScreen();
    expect(api.history.post.filter(({ url }) => url === `${address}/${verb}`)).toHaveLength(1);
  });
});
