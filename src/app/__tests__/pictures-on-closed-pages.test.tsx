/**
 * The pictures on a page that is not open to everybody — 24 Dec 2026.
 *
 * An image tag sends no token, so the address of a picture opens only what anybody may see. On an event for members
 * only, in a private organisation and on a draft the server cannot tell who is asking, and refuses. These four screens
 * then showed an empty box, to the organiser as well. They now ask for a link signed for the reader.
 *
 * The real screens; only the network is stubbed.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Image } from 'expo-image';
import { mediaImageUrl } from '@/lib/platform/media-url';
import { apiClient } from '@/lib/transport/apiClient';
import { ME, ORGANISATION, ORG_ID, renderScreen, resetSession, signIn } from './support/community-life';

let mockOpenedOn = '';

jest.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
  useLocalSearchParams: () => ({ id: mockOpenedOn }),
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));

/* eslint-disable import/first */
import EventDetailScreen from '../community-life/event/[id]';
import EditEventScreen from '../community-life/event/edit/[id]';
import OrgProfileScreen from '../community-life/org/[id]';
import EditOrganizationScreen from '../community-life/org/edit/[id]';
/* eslint-enable import/first */

// The first render loads a whole screen through real hooks.
jest.setTimeout(60_000);

const EVENT_ID = '01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d9e';
const EVENT = `/community-life/events/${EVENT_ID}`;

const COVER = '6f1b2c3d-4e5f-4a6b-8c9d-0e1f2a3b4c01';
const LOGO = '6f1b2c3d-4e5f-4a6b-8c9d-0e1f2a3b4c02';
const PHOTO = '6f1b2c3d-4e5f-4a6b-8c9d-0e1f2a3b4c03';

const organisation = {
  data: {
    organizationId: ORG_ID,
    slug: 'leeds-mauritians',
    name: 'Leeds Mauritians',
    summary: 'Mauritian community in Leeds',
    organizationTypeKey: 'cultural',
    status: 'Published',
    visibility: 'Private',
    membershipPolicy: 'RequestToJoin',
    acceptsMembership: true,
    viewerMembershipRole: 'Owner',
    viewerMembershipStatus: 'Active',
    ownerUserId: ME,
    coverMediaId: COVER,
    logoMediaId: LOGO,
    media: [{ mediaId: PHOTO, role: 'Gallery', order: 1 }],
    revision: 3,
  },
};

const event = {
  data: {
    eventId: EVENT_ID,
    title: 'Tuesday drop-in',
    summary: 'Tea, and help with forms.',
    description: 'Tea, and help with forms.',
    categoryKey: 'community-meeting',
    categoryName: 'Community meeting',
    schedule: {
      startsAt: '2027-03-02T18:00:00+00:00',
      endsAt: '2027-03-02T20:00:00+00:00',
      timeZoneId: 'Europe/London',
    },
    location: { countryCode: 'GB', cityName: 'Leeds', displayName: 'Leeds' },
    venue: { name: 'Civic Hall', addressLine1: 'Calverley Street' },
    capacity: { maximum: 40, goingCount: 3, interestedCount: 0, waitlistCount: 0, remainingPlaces: 37, isFull: false },
    isFree: true,
    status: 'Published',
    visibility: 'MembersOnly',
    revision: 3,
    organizerUserId: ME,
    hostName: 'Kwame Mensah',
    coverMediaId: COVER,
    media: [
      { mediaId: PHOTO, role: 'Gallery', order: 2 },
      { mediaId: COVER, role: 'Cover', order: 1 },
    ],
  },
};

let mock: MockAdapter;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  mock.onGet(ORGANISATION).reply(200, organisation);
  mock.onGet(EVENT).reply(200, event);
  signIn();
});

afterEach(() => {
  mock.restore();
  resetSession();
});

const signedUrl = (mediaId: string) => `/media/${mediaId}/signed-url`;
const linkTo = (mediaId: string) => `https://files.example.test/${mediaId}?exp=1&sig=abc`;

/** The server signs a link for whoever may read the page. */
const signsLinks = () => {
  for (const mediaId of [COVER, LOGO, PHOTO]) {
    mock.onPost(signedUrl(mediaId)).reply(200, {
      data: { mediaId, url: linkTo(mediaId), variant: 'original', expiresAt: '2026-12-24T16:00:00.000Z' },
    });
  }
};

const images = () => screen.UNSAFE_queryAllByType(Image);
const addressOf = (image: ReturnType<typeof images>[number]) =>
  (image.props as { source?: { uri?: string } }).source?.uri;

/** Where every picture on the screen is loaded from. */
const drawnFrom = () => images().map(addressOf);

/** What a phone does with a picture the server refuses to a request without a token: it says it did not load. */
const refusedWithoutToken = () =>
  act(() => {
    images()
      .filter((image) => addressOf(image)?.includes('/media/'))
      .forEach((image) => fireEvent(image, 'error'));
  });

describe.each([
  {
    page: 'an organisation',
    id: ORG_ID,
    Screen: OrgProfileScreen,
    before: undefined,
    pictures: [COVER, LOGO],
    size: 'original' as const,
  },
  {
    page: 'the gallery of an organisation',
    id: ORG_ID,
    Screen: OrgProfileScreen,
    before: async () => fireEvent.press(await screen.findByText('Gallery')),
    pictures: [COVER, LOGO, PHOTO],
    size: 'original' as const,
  },
  {
    page: 'an event',
    id: EVENT_ID,
    Screen: EventDetailScreen,
    before: undefined,
    pictures: [COVER, PHOTO],
    size: 'original' as const,
  },
  {
    page: 'the form for an organisation',
    id: ORG_ID,
    Screen: EditOrganizationScreen,
    before: undefined,
    pictures: [PHOTO],
    size: 'small' as const,
  },
  {
    page: 'the form for an event',
    id: EVENT_ID,
    Screen: EditEventScreen,
    before: undefined,
    pictures: [COVER, PHOTO],
    size: 'small' as const,
  },
])('on $page', ({ id, Screen, before, pictures, size }) => {
  const open = async () => {
    mockOpenedOn = id;
    renderScreen(<Screen />);
    await before?.();
    await waitFor(() => expect(drawnFrom()).toEqual(pictures.map((mediaId) => mediaImageUrl(mediaId, size))));
  };

  it('a picture that anybody may see is drawn from its address, without asking for a link', async () => {
    signsLinks();

    await open();

    expect(mock.history.post.filter(({ url }) => url?.includes('/signed-url'))).toEqual([]);
  });

  it('one that is refused without a token is drawn from a link signed for the reader', async () => {
    signsLinks();
    await open();

    refusedWithoutToken();

    await waitFor(() => expect(drawnFrom()).toEqual(pictures.map(linkTo)));
  });

  it('one that did not load says so, and a tap tries again', async () => {
    await open();
    for (const mediaId of pictures) mock.onPost(signedUrl(mediaId)).networkErrorOnce();

    refusedWithoutToken();

    const again = await screen.findAllByLabelText('Photo did not load. Tap to try again');
    expect(again).toHaveLength(pictures.length);

    signsLinks();
    fireEvent.press(again[0]!);
    await waitFor(() => expect(drawnFrom()).toEqual([mediaImageUrl(pictures[0], size)]));
    refusedWithoutToken();
    await waitFor(() => expect(drawnFrom()).toEqual([linkTo(pictures[0]!)]));
  });
});

it('somebody who is not signed in is told that a picture did not load, and is asked about it once', async () => {
  resetSession();
  mock.onPost(signedUrl(COVER)).reply(401);
  mock.onPost(signedUrl(LOGO)).reply(401);
  mockOpenedOn = ORG_ID;
  renderScreen(<OrgProfileScreen />);
  await waitFor(() => expect(drawnFrom()).toHaveLength(2));

  refusedWithoutToken();

  expect(await screen.findAllByLabelText('Photo did not load. Tap to try again')).toHaveLength(2);
  expect(mock.history.post.map(({ url }) => url)).toEqual([signedUrl(COVER), signedUrl(LOGO)]);
});

it('a page without a picture says nothing about one', async () => {
  mock.onGet(ORGANISATION).reply(200, {
    data: { ...organisation.data, coverMediaId: null, logoMediaId: null, media: [] },
  });
  mockOpenedOn = ORG_ID;
  renderScreen(<OrgProfileScreen />);

  await screen.findByText('Leeds Mauritians');

  expect(drawnFrom().filter(Boolean)).toEqual([]);
  expect(screen.queryByLabelText(/photo/i)).toBeNull();
});
