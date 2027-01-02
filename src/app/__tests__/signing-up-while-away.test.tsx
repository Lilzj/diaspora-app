/**
 * Signing up for an event, and applying for membership, while the organisation is suspended or archived (2 Jan 2027).
 *
 * The server takes neither for now, and says why in words that do not tell what became of the organisation. The page
 * says it once, where the button would be. Whoever signed up before can still take it back. When the organisation goes
 * away while the page is open, the refused request says it and the page is read again.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { apiClient } from '@/lib/transport/apiClient';
import { ORG_ID, refusal, renderScreen, resetSession, signIn } from './support/community-life';

const ID = '01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d9e';
const TIER = '01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d33';

const mockParams = jest.fn();
jest.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
  useLocalSearchParams: () => mockParams(),
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));

/* eslint-disable import/first */
import EventDetailScreen from '../community-life/event/[id]';
import OccurrenceScreen from '../community-life/occurrence/[id]';
import MembershipProgrammeScreen from '../community-life/membership/[id]';
import MembershipApplyScreen from '../community-life/membership/apply';
/* eslint-enable import/first */

// The first render loads a whole screen through real hooks.
jest.setTimeout(60000);

const EVENTS = '/community-life/events';
const RSVP = `${EVENTS}/${ID}/rsvp`;
const PROGRAMME = `/communities/${ORG_ID}/membership`;
const APPLY = `/communities/${ORG_ID}/memberships/applications`;
const TITLE = 'Quiz night';
const ORGANISATION = 'Mauritian Association of Leeds';
const NO_SIGN_UPS = 'This organization is not active at the moment, so nobody can sign up for its events.';
const NO_MEMBERS = 'This organization is not active at the moment, so nobody can apply for its membership.';

const SHARED = {
  title: TITLE,
  summary: 'Six rounds.',
  categoryKey: 'community-meeting',
  timeZoneId: 'Europe/London',
  location: { countryCode: 'GB', cityName: 'Leeds', displayName: 'Leeds' },
  capacity: { maximum: 40, goingCount: 40, interestedCount: 0, waitlistCount: 0, remainingPlaces: 0, isFull: true },
  isFree: true,
  revision: 1,
};

type Row = Record<string, unknown>;

const event = (over: Row = {}) => ({
  data: {
    ...SHARED,
    eventId: ID,
    organizerUserId: '9b0c7a52-14c5-4c0f-8a55-2f0f7a1f0b11',
    organizationId: ORG_ID,
    organizationName: ORGANISATION,
    description: 'Six rounds, and prizes.',
    schedule: { startsAt: '2035-03-06T18:00:00+00:00', endsAt: '2035-03-06T20:00:00+00:00', timeZoneId: 'Europe/London' },
    status: 'Published',
    visibility: 'Public',
    ...over,
  },
});

const date = (over: Row = {}) => ({
  data: {
    ...SHARED,
    occurrenceId: ID,
    seriesId: '01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d01',
    sequence: 1,
    startsAt: '2035-03-06T18:00:00+00:00',
    endsAt: '2035-03-06T20:00:00+00:00',
    localDate: '2035-03-06',
    status: 'Scheduled',
    eventStatus: 'Published',
    isNext: true,
    ...over,
  },
});

const programme = (over: Row = {}) => ({
  data: {
    organizationId: ORG_ID,
    organizationName: ORGANISATION,
    category: 'cultural-association',
    isVerified: true,
    visibility: 'Public',
    isOpen: true,
    requiresApproval: false,
    summary: 'Join us.',
    tiers: [
      {
        tierId: TIER,
        organizationId: ORG_ID,
        name: 'Friend',
        description: 'A friend of ours.',
        price: null,
        billingPeriod: 'Yearly',
        benefits: [],
        requirements: [],
        capacity: null,
        filledCount: 2,
        isFull: false,
        isRecommended: false,
        sortOrder: 0,
      },
    ],
    memberCount: 2,
    myStatus: 'Eligible',
    ...over,
  },
});

let mock: MockAdapter;
let consoleError: jest.SpyInstance;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  mockParams.mockReturnValue({ id: ID });
  signIn({ accountState: 'DiasporaVerified' });
});

afterEach(() => {
  mock.restore();
  consoleError.mockRestore();
  resetSession();
});

async function open(Screen: React.ComponentType, words: string) {
  // Whatever else a screen asks for is not there.
  mock.onAny().reply(404, {});
  renderScreen(<Screen />);
  await screen.findAllByText(words, {}, { timeout: 40000 });
}

const button = (name: string | RegExp) => screen.queryByRole('button', { name });
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 50))));

describe('the page of an event', () => {
  const PAGE = `${EVENTS}/${ID}`;

  it('says why nobody signs up, once, and offers no answer', async () => {
    mock.onGet(PAGE).reply(200, event({ cannotRsvpReason: NO_SIGN_UPS }));
    await open(EventDetailScreen, TITLE);

    expect(screen.getAllByText(NO_SIGN_UPS)).toHaveLength(1);
    expect(button(/^(Going|Interested|Join the waitlist)/)).toBeNull();
    expect(button(/^(Cancel my RSVP|Leave the waitlist)/)).toBeNull();
  });

  it.each([['says null', { cannotRsvpReason: null }], ['leaves it out', {}]])('offers both when the server %s', async (_how, said) => {
    mock.onGet(PAGE).reply(200, event(said));
    await open(EventDetailScreen, TITLE);

    expect(button('Join the waitlist')).toBeOnTheScreen();
    expect(button('Interested')).toBeOnTheScreen();
    expect(screen.queryByText(NO_SIGN_UPS)).toBeNull();
  });

  it.each([
    ['Going', 'You are marked as going.', 'Cancel my RSVP'],
    ['Interested', 'You are marked as interested.', 'Cancel my RSVP'],
    ['Waitlisted', 'You are on the waitlist.', 'Leave the waitlist'],
  ])('lets somebody who is %s take it back', async (answer, said, undo) => {
    mock.onGet(PAGE).reply(200, event({ cannotRsvpReason: NO_SIGN_UPS, viewerRsvpStatus: answer }));
    mock.onDelete(RSVP).reply(200, { data: { eventId: ID, status: 'Cancelled' } });
    await open(EventDetailScreen, TITLE);
    expect(screen.getByText(said)).toBeOnTheScreen();

    fireEvent.press(button(undo)!);

    await waitFor(() => expect(mock.history.delete.map(({ url }) => url)).toEqual([RSVP]));
    await waitFor(() => expect(screen.queryByText(said)).not.toBeOnTheScreen());
    expect(button(undo)).toBeNull();
    expect(screen.getByText(NO_SIGN_UPS)).toBeOnTheScreen();
    expect(mock.history.put).toEqual([]);
  });

  it('says why when it goes away while the page is open, and reads the page again', async () => {
    mock.onGet(PAGE).replyOnce(200, event()).onGet(PAGE).reply(200, event({ cannotRsvpReason: NO_SIGN_UPS }));
    mock.onPut(RSVP).reply(409, refusal('community-life.organization.not-active', NO_SIGN_UPS));
    await open(EventDetailScreen, TITLE);

    fireEvent.press(button('Interested')!);

    expect(await screen.findByText('That did not save')).toBeOnTheScreen();
    fireEvent.press(await screen.findByRole('button', { name: 'OK' }));
    await waitFor(() => expect(button('Interested')).not.toBeOnTheScreen());
    expect(screen.getAllByText(NO_SIGN_UPS)).toHaveLength(1);
  });

  it('says that an answer was not saved when the server gives no reason, and leaves the page', async () => {
    mock.onGet(PAGE).reply(200, event());
    mock.onPut(RSVP).reply(500, {});
    await open(EventDetailScreen, TITLE);

    fireEvent.press(button('Interested')!);

    expect(await screen.findByText('Your answer could not be saved. Try again in a moment.')).toBeOnTheScreen();
    fireEvent.press(await screen.findByRole('button', { name: 'OK' }));
    await settle();
    expect(mock.history.get.filter(({ url }) => url === PAGE)).toHaveLength(1);
    expect(button('Interested')).toBeOnTheScreen();
  });
});

describe('the page of one date of a series', () => {
  const PAGE = `${EVENTS}/occurrences/${ID}`;
  const WAIT = /^Every place for this date is taken/;

  it('says why nobody signs up, once, and offers no place', async () => {
    mock.onGet(PAGE).reply(200, date({ cannotRsvpReason: NO_SIGN_UPS }));
    await open(OccurrenceScreen, TITLE);

    expect(screen.getAllByText(NO_SIGN_UPS)).toHaveLength(1);
    expect(button(/^(Register for this date|Join the waiting list)/)).toBeNull();
    expect(screen.queryByText(WAIT)).toBeNull();
  });

  it('offers the waiting list while it is there', async () => {
    mock.onGet(PAGE).reply(200, date());
    await open(OccurrenceScreen, TITLE);

    expect(button('Join the waiting list')).toBeOnTheScreen();
    expect(screen.getByText(WAIT)).toBeOnTheScreen();
  });

  it('lets somebody who registered cancel, and tells them nothing else', async () => {
    mock.onGet(PAGE).reply(200, date({ cannotRsvpReason: NO_SIGN_UPS }));
    mock.onGet('/community-life/rsvps/mine').reply(200, {
      data: { items: [{ rsvpId: 'rsvp-1', eventId: ID, status: 'Going', partySize: 1 }], events: [], hasMore: false },
    });
    await open(OccurrenceScreen, TITLE);

    expect(await screen.findByRole('button', { name: 'Cancel my registration' })).toBeOnTheScreen();
    expect(screen.queryByText(NO_SIGN_UPS)).toBeNull();
  });

  it.each([
    ['somebody registers', null, 'Register for this date', 3, 4],
    ['somebody cancels', 'Going', 'Cancel my registration', 4, 3],
  ])('counts the places again when %s', async (_what, answer, label, before, after) => {
    const taken = (goingCount: number) =>
      date({ capacity: { ...SHARED.capacity, goingCount, remainingPlaces: 40 - goingCount, isFull: false } });
    const mine = answer ? [{ rsvpId: 'rsvp-1', eventId: ID, status: answer, partySize: 1 }] : [];
    mock.onGet(PAGE).replyOnce(200, taken(before)).onGet(PAGE).reply(200, taken(after));
    mock.onGet('/community-life/rsvps/mine').reply(200, { data: { items: mine, events: [], hasMore: false } });
    mock.onPut(RSVP).reply(200, { data: { eventId: ID, status: 'Going' } });
    mock.onDelete(RSVP).reply(200, { data: { eventId: ID, status: 'Cancelled' } });
    await open(OccurrenceScreen, TITLE);
    expect(screen.getByText(`${before} of 40 taken`)).toBeOnTheScreen();

    fireEvent.press(await screen.findByRole('button', { name: label }));

    expect(await screen.findByText(`${after} of 40 taken`)).toBeOnTheScreen();
  });

  it('says why when it goes away while the page is open, and reads the page again', async () => {
    mock.onGet(PAGE).replyOnce(200, date()).onGet(PAGE).reply(200, date({ cannotRsvpReason: NO_SIGN_UPS }));
    mock.onPut(RSVP).reply(409, refusal('community-life.organization.not-active', NO_SIGN_UPS));
    await open(OccurrenceScreen, TITLE);

    fireEvent.press(button('Join the waiting list')!);

    await waitFor(() => expect(button('Join the waiting list')).not.toBeOnTheScreen());
    expect(screen.getAllByText(NO_SIGN_UPS)).toHaveLength(1);
  });
});

describe('membership', () => {
  beforeEach(() => mockParams.mockReturnValue({ id: ORG_ID, organizationId: ORG_ID, tierId: TIER }));

  it('says why nobody applies, once, and offers no way in', async () => {
    mock.onGet(PROGRAMME).reply(200, programme({ cannotApplyReason: NO_MEMBERS }));
    await open(MembershipProgrammeScreen, 'Friend');

    expect(screen.getAllByText(NO_MEMBERS)).toHaveLength(1);
    expect(button('Join this community')).toBeNull();
    expect(screen.queryByText('You can join straight away')).toBeNull();
  });

  it.each([['says null', { cannotApplyReason: null }], ['leaves it out', {}]])('offers it when the server %s', async (_how, said) => {
    mock.onGet(PROGRAMME).reply(200, programme(said));
    await open(MembershipProgrammeScreen, 'Friend');

    expect(button('Join this community')).toBeOnTheScreen();
    expect(screen.getByText('You can join straight away')).toBeOnTheScreen();
  });

  it('keeps what somebody wrote when it goes away while the form is open', async () => {
    mock.onGet(PROGRAMME).replyOnce(200, programme()).onGet(PROGRAMME).reply(200, programme({ cannotApplyReason: NO_MEMBERS }));
    mock.onPost(APPLY).reply(409, refusal('communities.organization.not-active', NO_MEMBERS));
    await open(MembershipApplyScreen, 'Friend');
    fireEvent.changeText(screen.getByLabelText('Why would you like to join?, required'), 'I live next door.');

    fireEvent.press(button('Join now')!);

    await waitFor(() => expect(button('Join now')).not.toBeOnTheScreen());
    expect(screen.getAllByText(NO_MEMBERS)).toHaveLength(1);
    expect(screen.getByDisplayValue('I live next door.')).toBeOnTheScreen();
  });
});
