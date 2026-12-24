/**
 * A picture that does not load says so, and a tap tries again — 24 Dec 2026.
 *
 * On the pages of fundraisers, guides, businesses and embassies such a picture was an empty box, and a picture that
 * could not be asked for was "no image". The pages of events and organisations had stopped doing that already
 * (`pictures-on-closed-pages`), and these now do the same.
 *
 * The real screens; only the network is stubbed.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Image } from 'expo-image';
import { schemeColours } from '@/design-system';
import { mediaImageUrl } from '@/lib/platform/media-url';
import { apiClient } from '@/lib/transport/apiClient';
import { contrast } from '@/lib/__tests__/support/contrast';
import { ME, Surroundings, newClient, renderScreen, resetSession, signIn } from './support/community-life';

let mockOpenedOn = '';

jest.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
  useLocalSearchParams: () => ({ id: mockOpenedOn }),
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));

// It asks the navigator whether the page is in front, and there is no navigator here.
jest.mock('@/components/layout/FocusedStatusBar', () => ({ FocusedStatusBar: () => null }));

/* eslint-disable import/first */
import CampaignScreen from '../community-life/campaign/[id]';
import CampaignListScreen from '../community-life/campaign/index';
import GuideReaderScreen from '../guide/[id]';
import EditGuideScreen from '../guide/edit/[id]';
import EmbassyDetailScreen from '../intelligence/embassy/[id]';
import ProviderDetailScreen from '../provider/[id]';
import EditProviderScreen from '../provider/edit/[id]';
/* eslint-enable import/first */

// The first render loads a whole screen through real hooks.
jest.setTimeout(60_000);

/** The page, whichever kind it is. */
const ID = '01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d9e';

/** The picture at the top of a page, and one further down. */
const TOP = '6f1b2c3d-4e5f-4a6b-8c9d-0e1f2a3b4d01';
const INSIDE = '6f1b2c3d-4e5f-4a6b-8c9d-0e1f2a3b4d02';

const AGAIN = 'Photo did not load. Tap to try again';

const money = (amount: number) => ({
  amount,
  currency: 'GBP',
  minorUnits: amount * 100,
  exponent: 2,
  symbol: '£',
});

const campaign = {
  campaignId: ID,
  title: 'A new roof for the hall',
  summary: 'The hall lets the rain in.',
  story: 'The hall lets the rain in.',
  coverImage: TOP,
  gallery: [],
  category: 'Community Project',
  status: 'Active',
  progress: {
    target: money(5000),
    raised: money(1200),
    percentage: 24,
    supporterCount: 6,
    deadline: null,
    daysRemaining: null,
  },
  beneficiaryType: 'Community',
  beneficiaryName: 'Leeds Mauritians',
  urgency: 'Normal',
  acceptedKinds: ['Money'],
  organizerId: 'member-organiser',
  organizerName: 'Kwame Mensah',
  isVerified: false,
  createdAt: '2026-12-01T09:00:00.000Z',
  publishedAt: '2026-12-01T09:00:00.000Z',
  canManage: false,
  canDonate: true,
  availableTransitions: [],
};

const block = (kind: string, mediaId: string | null) => ({
  blockId: `block-${kind}`,
  kind,
  order: 0,
  content: 'The form to bring',
  mediaId,
  metadata: null,
});

const guide = {
  guideId: ID,
  slug: 'renewing-a-passport-in-abuja',
  title: 'Renewing a passport in Abuja',
  summary: null,
  excerpt: null,
  categoryKey: 'immigration',
  language: 'en',
  translationGroupId: ID,
  status: 'Published',
  visibility: 'Public',
  moderationState: 'Clear',
  isFeatured: false,
  publishedAt: '2026-12-01T09:00:00.000Z',
  firstPublishedAt: '2026-12-01T09:00:00.000Z',
  createdAt: '2026-12-01T08:00:00.000Z',
  countryCode: 'NG',
  difficulty: 'Beginner',
  readingTimeMinutes: 1,
  wordCount: 40,
  currentVersion: 1,
  revision: 2,
  authorId: ME,
  author: null,
  sections: [{ sectionId: 'section-1', title: 'What to bring', order: 0, blocks: [block('Image', INSIDE)] }],
  tags: [],
  mediaReferences: [{ mediaId: TOP, role: 'Hero', order: 0, caption: null }],
  providers: [],
  trustMark: { state: 'None', badge: null, reason: null, verifiedAt: null },
  engagement: {
    views: 3,
    uniqueViews: 3,
    helpfulCount: 0,
    notHelpfulCount: 0,
    bookmarkCount: 0,
    shareCount: 0,
    commentCount: 0,
  },
  seo: null,
  viewer: null,
};

const photoOf = (mediaId: string, role: string) => ({ mediaId, role, position: 0, caption: null, isClaimed: true });

const business = {
  providerId: ID,
  slug: 'mama-put-kitchen',
  name: 'Mama Put Kitchen',
  providerType: 'Business',
  status: 'Active',
  visibility: 'Public',
  deliveryMode: 'InPerson',
  isFeatured: false,
  category: { slug: 'food', name: 'Food' },
  profile: { description: 'Home cooking, to eat in or take away.', summary: 'Home cooking.' },
  location: { cityName: 'Leeds', displayName: 'Leeds' },
  owner: { userId: ME, displayName: 'Kwame Mensah' },
  coverMedia: photoOf(TOP, 'Cover'),
  gallery: [photoOf(INSIDE, 'Gallery')],
  tags: [],
  services: [],
  contactMethods: [],
  availability: { kind: 'Unspecified', timeZoneId: 'Europe/London', operatingHours: [] },
  verification: { isVerified: false, status: 'None', verifiedKinds: [] },
  reviewSummary: { average: 0, totalReviews: 0, distribution: {} },
  viewerState: { canManage: true },
  createdAt: '2026-12-01T09:00:00.000Z',
};

const embassy = {
  embassyId: ID,
  name: 'High Commission of Ghana',
  description: null,
  countryCode: 'GB',
  servesCountryCode: 'GH',
  city: 'London',
  address: '13 Belgrave Square',
  telephone: null,
  emergencyTelephone: '+44 20 7946 0000',
  email: null,
  website: null,
  appointmentUrl: null,
  mediaId: TOP,
  isVerified: true,
  isActive: true,
  officeHours: [],
  services: [],
  availableLocales: [],
  revision: null,
};

const CAMPAIGN = `/communities/campaigns/${ID}`;
const CAMPAIGNS = '/communities/campaigns';
const GUIDE = `/guides/${ID}`;
const BUSINESS = `/providers/${ID}`;
const EMBASSY = `/intelligence/embassies/${ID}`;

let mock: MockAdapter;

/** Answers what the pages ask for, with these changes. */
function serve(changes: { campaign?: object; guide?: object; business?: object; embassy?: object } = {}) {
  mock.onGet(CAMPAIGN).reply(200, { data: { ...campaign, ...changes.campaign } });
  mock
    .onGet(CAMPAIGNS)
    .reply(200, { data: { items: [{ ...campaign, ...changes.campaign }], nextCursor: null, hasMore: false } });
  mock.onGet(GUIDE).reply(200, { data: { ...guide, ...changes.guide } });
  mock.onGet(BUSINESS).reply(200, { data: { ...business, ...changes.business } });
  mock.onGet(EMBASSY).reply(200, { data: { ...embassy, ...changes.embassy } });
}

const record = (mediaId: string) => `/media/${mediaId}`;
const signedUrl = (mediaId: string) => `/media/${mediaId}/signed-url`;

/** The link that comes with a file's record. The server signs it for fifteen minutes, as it does every other. */
const linkInRecord = (mediaId: string) => `https://files.example.test/${mediaId}?exp=1&sig=record`;
const linkTo = (mediaId: string) => `https://files.example.test/${mediaId}?exp=2&sig=reader`;

/** The server signs a link for whoever may see the picture. */
const signsLinks = () => {
  for (const mediaId of [TOP, INSIDE]) {
    mock.onPost(signedUrl(mediaId)).reply(200, {
      data: { mediaId, url: linkTo(mediaId), variant: 'original', expiresAt: '2026-12-24T16:00:00.000Z' },
    });
  }
};

/** Nobody answers about a link. */
const answersNobody = () => {
  for (const mediaId of [TOP, INSIDE]) mock.onPost(signedUrl(mediaId)).networkError();
};

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  serve();
  for (const mediaId of [TOP, INSIDE]) {
    mock.onGet(record(mediaId)).reply(200, { data: { mediaId, url: linkInRecord(mediaId), thumbnailUrl: null } });
  }
  mockOpenedOn = ID;
  signIn();
});

afterEach(() => {
  mock.restore();
  resetSession();
});

const addressOf = (image: ReturnType<typeof screen.UNSAFE_queryAllByType>[number]) =>
  (image.props as { source?: { uri?: string } }).source?.uri ?? '';

/** The page's own pictures. */
const pictures = () =>
  screen.UNSAFE_queryAllByType(Image).filter((image) => [TOP, INSIDE].some((id) => addressOf(image).includes(id)));

/** Where each of them is loaded from, in the order they stand on the page. */
const drawnFrom = () => pictures().map(addressOf);

/** What a phone says of a picture that will not open. */
const willNotOpen = () => act(() => pictures().forEach((image) => fireEvent(image, 'error')));

const asked = (method: 'get' | 'post', url: string) =>
  mock.history[method].filter((request) => request.url === url).length;

const openAddress = (mediaId: string) => mediaImageUrl(mediaId, 'original');

describe.each([
  { page: 'a fundraiser', Screen: CampaignScreen, files: [TOP], from: linkInRecord },
  { page: 'the list of fundraisers', Screen: CampaignListScreen, files: [TOP], from: linkInRecord },
  { page: 'a guide', Screen: GuideReaderScreen, files: [TOP, INSIDE], from: openAddress },
  { page: 'the form for a guide', Screen: EditGuideScreen, files: [TOP], from: openAddress },
  { page: 'a business', Screen: ProviderDetailScreen, files: [TOP, INSIDE], from: openAddress },
  {
    page: 'the form for a business',
    Screen: EditProviderScreen,
    files: [TOP, INSIDE],
    from: (mediaId: string) => mediaImageUrl(mediaId, 'small'),
  },
  { page: 'an embassy', Screen: EmbassyDetailScreen, files: [TOP], from: linkInRecord },
])('on $page', ({ Screen, files, from }) => {
  const open = async () => {
    renderScreen(<Screen />);
    await waitFor(() => expect(drawnFrom()).toHaveLength(files.length));
  };

  it('a picture that opens is drawn, without asking for another link', async () => {
    await open();

    expect(drawnFrom()).toEqual(files.map(from));
    expect(screen.queryByLabelText(AGAIN)).toBeNull();
    expect(files.map((mediaId) => asked('post', signedUrl(mediaId)))).toEqual(files.map(() => 0));
  });

  it('one that will not open is drawn from a link signed for the reader', async () => {
    signsLinks();
    await open();

    willNotOpen();

    await waitFor(() => expect(drawnFrom()).toEqual(files.map(linkTo)));
  });

  it('one that did not load says so, and opens after a tap', async () => {
    answersNobody();
    await open();

    willNotOpen();

    const again = await screen.findAllByLabelText(AGAIN);
    expect(again).toHaveLength(files.length);
    expect(drawnFrom()).toEqual([]);

    fireEvent.press(again[0]!);

    await waitFor(() => expect(drawnFrom()).toEqual([from(files[0]!)]));
    expect(screen.queryAllByLabelText(AGAIN)).toHaveLength(files.length - 1);
  });
});

/** What the pages say of a picture that is coming, failed or gone. */
const ABOUT_A_PICTURE = /photo did not load|photo unavailable|loading photo|image unavailable|loading (the campaign )?image/i;

const drawsIcon = (name: string, size: string) => screen.UNSAFE_queryAllByProps({ name, size }).length > 0;

describe('a page without a picture looks as it did', () => {
  it.each([
    {
      page: 'a fundraiser',
      Screen: CampaignScreen,
      without: { campaign: { coverImage: null } },
      looks: () => screen.getByLabelText('This campaign has no image'),
    },
    {
      page: 'the list of fundraisers',
      Screen: CampaignListScreen,
      without: { campaign: { coverImage: null } },
      looks: () => screen.getByLabelText('This campaign has no image'),
    },
    {
      page: 'a guide',
      Screen: GuideReaderScreen,
      without: { guide: { mediaReferences: [], sections: [] } },
      looks: () => expect(drawsIcon('book-outline', 'xl')).toBe(true),
    },
    {
      page: 'the form for a guide',
      Screen: EditGuideScreen,
      without: { guide: { mediaReferences: [] } },
      looks: () => {
        screen.getByText('Cover photo');
        expect(screen.queryByText('Remove cover photo')).not.toBeOnTheScreen();
      },
    },
    {
      page: 'a business',
      Screen: ProviderDetailScreen,
      without: { business: { coverMedia: null, gallery: [] } },
      looks: () => expect(drawsIcon('business-outline', 'lg')).toBe(true),
    },
    {
      page: 'an embassy',
      Screen: EmbassyDetailScreen,
      without: { embassy: { mediaId: null } },
      looks: () => screen.getByText('+44 20 7946 0000'),
    },
  ])('$page', async ({ Screen, without, looks }) => {
    serve(without);
    renderScreen(<Screen />);

    await waitFor(() => looks());

    expect(drawnFrom()).toEqual([]);
    expect(screen.queryByLabelText(ABOUT_A_PICTURE)).toBeNull();
    expect([...mock.history.get, ...mock.history.post].filter(({ url }) => url?.startsWith('/media/'))).toEqual([]);
  });
});

describe('a picture that could not be asked for is not one that is missing', () => {
  it.each([
    ['a fundraiser', CampaignScreen],
    ['the list of fundraisers', CampaignListScreen],
    ['an embassy', EmbassyDetailScreen],
  ])('%s says that it did not load, and opens it after a tap', async (_page, Screen) => {
    mock.onGet(record(TOP)).networkError();
    answersNobody();
    renderScreen(<Screen />);

    const again = await screen.findByLabelText(AGAIN);
    expect(screen.queryByLabelText('This campaign has no image')).toBeNull();

    signsLinks();
    fireEvent.press(again);

    await waitFor(() => expect(drawnFrom()).toEqual([linkTo(TOP)]));
  });
});

describe('a picture the server does not have', () => {
  const gone = () => mock.onGet(record(TOP)).reply(404, { title: 'Not found', status: 404 });

  it.each([
    ['a fundraiser', CampaignScreen],
    ['the list of fundraisers', CampaignListScreen],
  ])('is said to be unavailable by %s, which offers no second try and asks for no link', async (_page, Screen) => {
    gone();
    renderScreen(<Screen />);

    expect(await screen.findByLabelText('Photo unavailable')).toBeTruthy();
    expect(screen.queryByLabelText('This campaign has no image')).toBeNull();
    expect(screen.queryByLabelText(AGAIN)).toBeNull();
    expect(asked('post', signedUrl(TOP))).toBe(0);
  });

  it('leaves the page of an embassy as it is without one, so the emergency line stays where it is', async () => {
    gone();
    renderScreen(<EmbassyDetailScreen />);

    await screen.findByText('+44 20 7946 0000');
    await waitFor(() => expect(asked('get', record(TOP))).toBe(1));
    // What the answer changes is drawn a moment after it came.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

    expect(drawnFrom()).toEqual([]);
    expect(screen.queryByLabelText(ABOUT_A_PICTURE)).toBeNull();
    expect(asked('post', signedUrl(TOP))).toBe(0);
  });
});

it('a fundraiser opened from the list has the picture the list has, without asking again', async () => {
  const queries = newClient();
  // The app keeps what it read for five minutes after the last screen that showed it. The tests' client keeps nothing.
  queries.setQueryDefaults(['media', 'asset'], { gcTime: 5 * 60 * 1000 });
  render(
    <Surroundings queries={queries}>
      <CampaignListScreen />
    </Surroundings>
  );
  await waitFor(() => expect(drawnFrom()).toEqual([linkInRecord(TOP)]));

  screen.rerender(
    <Surroundings queries={queries}>
      <CampaignScreen />
    </Surroundings>
  );

  await screen.findByText('Where it goes');
  await waitFor(() => expect(drawnFrom()).toEqual([linkInRecord(TOP)]));
  expect(asked('get', record(TOP))).toBe(1);
});

it.each([
  ['Video', 'This video cannot be played in the app'],
  ['Attachment', 'This file cannot be opened in the app'],
])('a guide does not offer to try a %s again, which no photo can show', async (kind, words) => {
  serve({
    guide: {
      mediaReferences: [],
      sections: [{ ...guide.sections[0], blocks: [block(kind, INSIDE)] }],
    },
  });
  renderScreen(<GuideReaderScreen />);

  await screen.findByText('The form to bring');

  expect(await screen.findByText(words)).toBeTruthy();
  expect(drawnFrom()).toEqual([]);
  expect(screen.queryByLabelText(AGAIN)).toBeNull();
});

it('what stands in place of a picture in a guide can be seen in a reading theme that is not the phone’s', async () => {
  serve({
    guide: {
      mediaReferences: [],
      sections: [
        { ...guide.sections[0], blocks: [block('Image', null), block('Video', INSIDE), block('Attachment', INSIDE)] },
      ],
    },
  });
  renderScreen(<GuideReaderScreen />);

  // The phone is light here.
  fireEvent.press(await screen.findByLabelText('Reading mode'));
  fireEvent.press(await screen.findByText('Dark'));

  const panel = schemeColours.dark['surface-muted'];
  for (const name of ['image-outline', 'videocam-outline', 'document-outline']) {
    const drawn = screen.UNSAFE_queryAllByProps({ name }).map((icon) => (icon.props as { color?: string }).color);
    const colour = drawn.find((value) => value !== undefined);
    expect([name, colour && contrast(colour, panel) > 2]).toEqual([name, true]);
  }
});
