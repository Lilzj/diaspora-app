/**
 * Paying to come to an event, on its own page and on the page of one date (1 Jan 2027).
 *
 * The server says who may pay. Somebody needs a place first, so the answer changes with theirs.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { apiClient } from '@/lib/transport/apiClient';
import { ME, ORG_ID, renderScreen, resetSession, signIn } from './support/community-life';

jest.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
  useLocalSearchParams: () => ({ id: '01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d9e' }),
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));

/* eslint-disable import/first */
import EventDetailScreen from '../community-life/event/[id]';
import OccurrenceScreen from '../community-life/occurrence/[id]';
/* eslint-enable import/first */

// The first render loads a whole screen through real hooks.
jest.setTimeout(60000);

const ID = '01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d9e';
const SERIES_ID = '01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d01';
const EVENTS = '/community-life/events';
const QUOTE = '/financial/direct-payments/quote';
const SOMEBODY = '9b0c7a52-14c5-4c0f-8a55-2f0f7a1f0b11';
const TITLE = 'Quiz night';

const PRICE = { isFree: false, entryPrice: 12, entryCurrency: 'GBP' };
const AT_THE_DOOR = { isFree: false, entryPrice: null, entryCurrency: null };
const PAY = 'Pay £12.00 entry from your wallet';
const PLACE_FIRST = 'Say that you are going first. Then you can pay the £12 entry from your wallet.';

const SHARED = {
  title: TITLE,
  summary: 'Six rounds.',
  categoryKey: 'community-meeting',
  timeZoneId: 'Europe/London',
  location: { countryCode: 'GB', cityName: 'Leeds', displayName: 'Leeds' },
  capacity: { maximum: 40, goingCount: 3, interestedCount: 0, waitlistCount: 0, remainingPlaces: 37, isFull: false },
  revision: 1,
};

const organisedBy = (organizerUserId: string, organizationId: string | null = null) => ({
  organizerUserId,
  organizationId,
  organizationName: organizationId ? 'Mauritian Association of Leeds' : null,
  hostName: 'Kwame Mensah',
});

const pounds = (major: number) => ({
  amount: major, currency: 'GBP', minorUnits: major * 100, exponent: 2, symbol: '£',
});

const quote = (over: Record<string, unknown> = {}) => ({
  data: {
    subjectType: 'Event',
    subjectId: ID,
    description: `Entry to ${TITLE}`,
    payeeUserId: SOMEBODY,
    price: pounds(12),
    balance: pounds(50),
    shortfall: null,
    canPay: true,
    refusalCode: null,
    refusalMessage: null,
    payment: null,
    ...over,
  },
});
const NO_PLACE = quote({ canPay: false, refusalCode: 'financial.direct_payment.place_first', refusalMessage: 'No place.' });

let mock: MockAdapter;
let consoleError: jest.SpyInstance;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  signIn({ accountState: 'DiasporaVerified' });
});

afterEach(() => {
  mock.restore();
  consoleError.mockRestore();
  resetSession();
});

const organisers = { nobody: organisedBy(SOMEBODY), me: organisedBy(ME), organisation: organisedBy(SOMEBODY, ORG_ID) };

const PAGES = [
  {
    name: 'an event',
    Screen: EventDetailScreen,
    serve: (organiser: ReturnType<typeof organisedBy>, cost: object, answer: string | null) =>
      mock.onGet(`${EVENTS}/${ID}`).reply(200, {
        data: {
          ...SHARED,
          ...organiser,
          ...cost,
          eventId: ID,
          description: 'Six rounds, and prizes.',
          schedule: {
            startsAt: '2035-03-06T18:00:00+00:00',
            endsAt: '2035-03-06T20:00:00+00:00',
            timeZoneId: 'Europe/London',
          },
          status: 'Published',
          visibility: 'Public',
          viewerRsvpStatus: answer,
        },
      }),
  },
  {
    name: 'one date of a series',
    Screen: OccurrenceScreen,
    serve: (organiser: ReturnType<typeof organisedBy>, cost: object, answer: string | null) => {
      mock.onGet(`${EVENTS}/occurrences/${ID}`).reply(200, {
        data: {
          ...SHARED,
          ...cost,
          occurrenceId: ID,
          seriesId: SERIES_ID,
          sequence: 1,
          startsAt: '2035-03-06T18:00:00+00:00',
          endsAt: '2035-03-06T20:00:00+00:00',
          localDate: '2035-03-06',
          status: 'Scheduled',
          eventStatus: 'Published',
          viewerRsvpStatus: answer,
          isNext: true,
        },
      });
      mock.onGet(`${EVENTS}/series/${SERIES_ID}`).reply(200, {
        data: {
          ...SHARED,
          ...organiser,
          // The date has its own price by now.
          isFree: true,
          seriesId: SERIES_ID,
          recurrence: { frequency: 'Weekly', interval: 1, byWeekday: [2], byMonthDay: [], endKind: 'Never', exceptions: [] },
          startDate: '2035-03-06',
          startTime: '18:00:00',
          durationMinutes: 120,
          status: 'Published',
          visibility: 'Public',
        },
      });
    },
  },
];

const asked = () => mock.history.get.filter(({ url }) => url === QUOTE);

async function open(Screen: React.ComponentType) {
  // Whatever else a screen asks for is not there.
  mock.onAny().reply(404, {});
  renderScreen(<Screen />);
  await screen.findAllByText(TITLE, {}, { timeout: 40000 });
}

describe.each(PAGES)('the page of $name', ({ Screen, serve }) => {
  it('offers to pay whoever has a place', async () => {
    serve(organisers.nobody, PRICE, 'Going');
    mock.onGet(QUOTE).reply(200, quote());
    await open(Screen);

    expect(await screen.findByRole('button', { name: PAY })).toBeTruthy();
    expect(asked()[0].params).toEqual({ subjectType: 'Event', subjectId: ID });
    expect(screen.queryByText(PLACE_FIRST)).toBeNull();
  });

  it('says what comes first to whoever has none', async () => {
    serve(organisers.nobody, PRICE, null);
    mock.onGet(QUOTE).reply(200, NO_PLACE);
    await open(Screen);

    expect(await screen.findByText(PLACE_FIRST)).toBeTruthy();
    expect(screen.queryByRole('button', { name: PAY })).toBeNull();
  });

  it('shows a payment that was made, with a place or without', async () => {
    serve(organisers.nobody, PRICE, null);
    const payment = { paymentIntentId: 'payment-1', amount: pounds(12), createdAt: '2027-01-01T10:00:00Z' };
    mock.onGet(QUOTE).reply(200, quote({ ...NO_PLACE.data, payment }));
    await open(Screen);

    expect(await screen.findByText('You paid £12.00 for this')).toBeTruthy();
    expect(screen.queryByText(PLACE_FIRST)).toBeNull();
    expect(screen.queryByRole('button', { name: PAY })).toBeNull();
  });

  it('offers to pay an organisation like anybody else', async () => {
    serve(organisers.organisation, PRICE, 'Going');
    mock.onGet(QUOTE).reply(200, quote({ payeeUserId: null, payeeOrganizationId: ORG_ID }));
    await open(Screen);

    // Kwame Mensah fronts it, and gets none of it.
    fireEvent.press(await screen.findByRole('button', { name: PAY }));
    expect(await screen.findByLabelText('To, Mauritian Association of Leeds')).toBeTruthy();
    expect(screen.getByText(/^It goes straight into the wallet of Mauritian Association of Leeds\./)).toBeTruthy();
  });

  it.each([
    ['its organiser', organisers.me, PRICE],
    ['anybody, when it is paid at the door', organisers.nobody, AT_THE_DOOR],
    ['anybody, when it is free', organisers.nobody, { isFree: true }],
  ])('offers no payment to %s', async (_who, organiser, cost) => {
    serve(organiser, cost, 'Going');
    mock.onGet(QUOTE).reply(200, quote());
    await open(Screen);

    await expect(screen.findByText(/from your wallet|paid at the door/, {}, { timeout: 500 })).rejects.toThrow();
    expect(asked()).toEqual([]);
  });
});

it('asks the server again once somebody has answered', async () => {
  PAGES[0].serve(organisers.nobody, PRICE, null);
  mock.onGet(QUOTE).replyOnce(200, NO_PLACE).onGet(QUOTE).reply(200, quote());
  mock.onPut(`${EVENTS}/${ID}/rsvp`).reply(200, { data: { eventId: ID, status: 'Going' } });
  await open(EventDetailScreen);
  await screen.findByText(PLACE_FIRST);

  fireEvent.press(screen.getByRole('button', { name: /^Going/ }));
  // The dialog that says so lies over the page.
  fireEvent.press(await screen.findByRole('button', { name: 'OK' }));

  expect(await screen.findByRole('button', { name: PAY })).toBeTruthy();
  await waitFor(() => expect(screen.queryByText(PLACE_FIRST)).not.toBeOnTheScreen());
});

it('tells whoever waits for a place when they can pay', async () => {
  PAGES[0].serve(organisers.nobody, PRICE, 'Waitlisted');
  mock.onGet(QUOTE).reply(200, NO_PLACE);
  await open(EventDetailScreen);

  expect(await screen.findByText('You can pay the £12 entry from your wallet once you have a place.')).toBeTruthy();
});
