/**
 * What somebody fills in about a new series reaches the server, and its pages say whether there is
 * anything to pay — 24 Dec 2026.
 *
 * The form asked for a price per date, an area and a kind of event, and none of them arrived. The
 * price was left out, because the server has nowhere for one, so a series that costs something was
 * published as free. The area went under a name the server does not have. The kind of event went as
 * "other", whatever was chosen. The page of a series said "Free" of every one.
 *
 * The screens, the router and the API client are the app's own. What stands in for the server keeps
 * only what its request has a name for, as the server does.
 */
// First, to keep the stand-in `jest.setup.js` has for it: see `event-series-edit.test.tsx`.
import 'react-native-reanimated';
import type { QueryClient } from '@tanstack/react-query';
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { Stack } from 'expo-router';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { apiClient } from '@/lib/transport/apiClient';
import type { SeriesWire } from '@/lib/api/community-programme-api';
import { deviceTimeZone } from '@/lib/platform/event-timezone';
import { useLocationStore } from '@/store/location';
import { MY_ORGANISATIONS, newClient, resetSession, signIn, Surroundings } from './support/community-life';
import { aDate, aSeries } from './support/event-series';
import OccurrenceScreen from '../community-life/occurrence/[id]';
import CreateSeriesScreen from '../community-life/series/create';
import SeriesDetailScreen from '../community-life/series/[id]';

jest.unmock('expo-router');

// The first render draws a whole screen through real hooks.
jest.setTimeout(60000);

const ALL_SERIES = '/community-life/events/series';
const SERIES = `${ALL_SERIES}/${aSeries.seriesId}`;
const FORM = '/community-life/series/create';
const PAGE = `/community-life/series/${aSeries.seriesId}`;
const DATE_PAGE = `/community-life/occurrence/${aDate.occurrenceId}`;

/** What the server makes of `CreateEventSeriesRequest`. It says nothing of a name it does not know. */
const made = (request: Record<string, never>): SeriesWire => ({
  ...aSeries,
  title: request.title,
  summary: request.summary,
  description: request.description,
  categoryKey: request.categoryKey,
  location: {
    countryCode: request.countryCode,
    regionName: request.regionName ?? null,
    cityName: request.cityName,
    displayName: request.cityName,
  },
  venue: request.venue,
  capacity: request.capacity ?? null,
  isFree: request.isFree ?? true,
  entryPrice: request.entryPrice || null,
  entryCurrency: request.entryCurrency ?? null,
  status: request.publish ? 'Published' : 'Draft',
});

let queries: QueryClient;

const routes = {
  _layout: () => (
    <Surroundings queries={queries}>
      <Stack screenOptions={{ headerShown: false }} />
    </Surroundings>
  ),
  'community-life/series/[id]': SeriesDetailScreen,
  'community-life/series/create': CreateSeriesScreen,
  'community-life/occurrence/[id]': OccurrenceScreen,
};

let mock: MockAdapter;
let consoleError: jest.SpyInstance;
/** What the server holds. */
let held: SeriesWire;

beforeEach(() => {
  held = aSeries;
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  signIn({ accountState: 'DiasporaVerified', residenceCountry: 'GB' });
  // The town is filled in from here.
  useLocationStore.setState(({ currentLocation }) => ({
    currentLocation: { ...currentLocation, cityName: 'Leeds', countryCode: 'GB' },
  }));
  queries = newClient();

  mock = new MockAdapter(apiClient);
  mock.onGet(MY_ORGANISATIONS).reply(200, { data: [] });
  mock.onGet('/community-life/catalogue').reply(200, {
    data: {
      eventCategories: [
        { key: 'networking', name: 'Networking' },
        { key: 'support-session', name: 'Support session' },
      ],
    },
  });
  mock.onPost(ALL_SERIES).reply(({ data }) => {
    held = made(JSON.parse(data));
    return [201, { data: held }];
  });
  mock.onGet(SERIES).reply(() => [200, { data: held }]);
  mock.onGet(`${SERIES}/occurrences`).reply(200, { data: { items: [], nextCursor: null, hasMore: false } });
  mock.onGet(`/community-life/events/occurrences/${aDate.occurrenceId}`).reply(200, { data: aDate });
});

afterEach(() => {
  mock.restore();
  consoleError.mockRestore();
  resetSession();
  useLocationStore.setState(useLocationStore.getInitialState());
});

/** Opens the app at an address. Whatever else a screen asks for is not there. */
async function open(address: string) {
  mock.onAny().reply(404, {});
  await renderRouter(routes, { initialUrl: address });
}

const press = async (name: string) => fireEvent.press(await screen.findByRole('button', { name }));
const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);

/** The rows of a page's details, as a screen reader says them. */
const rows = (label: string) =>
  screen.queryAllByLabelText(new RegExp(`^${label}: `)).map((row) => row.props.accessibilityLabel as string);

/** Opens the form and fills in what it cannot do without. */
async function startSeries() {
  await open(FORM);
  await screen.findByLabelText('What is it called?, required');
  type('What is it called?, required', 'Tuesday drop-in');
  type('What happens?, required', 'Tea, and help with forms.');
  type('First date, required', '2027-03-02');
  type('Address, required', '1 High Street');
}

/** Publishes it, and waits for the page of the series that it opens. */
async function publish() {
  await press('Publish');
  await screen.findByText('All dates');
  expect(screen).toHavePathname(PAGE);
}

const sent = () => mock.history.post.map((request) => ({ to: request.url, body: JSON.parse(request.data) }));

describe('the form for a new series', () => {
  it('sends all that was filled in, in the server’s names, and the page of the series says it', async () => {
    await startSeries();
    await press('Kind of event: Networking. Change');
    await press('Support session');
    type('Area, optional', 'Holbeck');
    type('Places per date, optional', '40');
    fireEvent(screen.getByRole('switch', { name: 'People pay to come' }), 'valueChange', true);
    expect(screen.getByText('Pay on the door')).toBeTruthy();
    await publish();

    // The whole of it, so that a name the server does not have shows as well as one that is missing.
    expect(sent()).toEqual([
      {
        to: ALL_SERIES,
        body: {
          title: 'Tuesday drop-in',
          summary: 'Tea, and help with forms.',
          description: 'Tea, and help with forms.',
          categoryKey: 'support-session',
          startDate: '2027-03-02',
          startTime: '18:30',
          durationMinutes: 90,
          timeZoneId: deviceTimeZone(),
          recurrence: expect.objectContaining({ frequency: 'Weekly', interval: 1, endKind: 'Never' }),
          countryCode: 'GB',
          regionName: 'Holbeck',
          cityName: 'Leeds',
          venue: { addressLine1: '1 High Street' },
          capacity: 40,
          isFree: false,
          entryPrice: 0,
          publish: true,
        },
      },
    ]);
    expect(rows('Cost')).toEqual(['Cost: Pay on the door']);
    expect(rows('Where')).toEqual(['Where: 1 High Street, Holbeck, Leeds']);
  });

  it('makes a free one unless somebody says otherwise', async () => {
    await startSeries();
    expect(screen.getByText('Free entry')).toBeTruthy();
    await publish();

    expect(sent()[0].body.isFree).toBe(true);
    expect(rows('Cost')).toEqual(['Cost: Free entry']);
  });

  it('takes what one person pays to come, in the currency of whoever organises it', async () => {
    await startSeries();
    expect(screen.queryByLabelText(/^Price per person/)).toBeNull();
    fireEvent(screen.getByRole('switch', { name: 'People pay to come' }), 'valueChange', true);
    fireEvent.changeText(screen.getByLabelText('Price per person in GBP (optional)'), '12.50');
    expect(screen.getByText('£12.50 per person')).toBeTruthy();
    await publish();

    expect(sent()[0].body).toMatchObject({ isFree: false, entryPrice: 12.5, entryCurrency: 'GBP' });
    expect(rows('Cost')).toEqual(['Cost: £12.50 per person']);
  });

  it('does not publish a price that is no number', async () => {
    await startSeries();
    fireEvent(screen.getByRole('switch', { name: 'People pay to come' }), 'valueChange', true);
    fireEvent.changeText(screen.getByLabelText('Price per person in GBP (optional)'), 'ten');
    await press('Publish');

    expect(screen.getByText(/The entry price must be a number above zero/)).toBeTruthy();
    expect(sent()).toEqual([]);
  });
});

describe.each([
  ['a series', PAGE, 'Where: 1 High Street, Holbeck, Leeds'],
  // What the server says of a date has no street address in it.
  ['one date of a series', DATE_PAGE, 'Where: Holbeck, Leeds'],
])('the page of %s', (_page, address, where) => {
  it('says where it is, and names no place twice', async () => {
    await open(address);

    expect(await screen.findByLabelText(/^Where: /)).toBeTruthy();
    expect(rows('Where')).toEqual([where]);
  });

  it.each([
    [true, 'Cost: Free entry'],
    [false, 'Cost: Pay on the door'],
  ])('says what it costs to come (free: %s)', async (isFree, row) => {
    held = { ...aSeries, isFree };
    await open(address);

    expect(await screen.findByLabelText(row)).toBeTruthy();
    expect(rows('Cost')).toEqual([row]);
  });
});

it('says nothing of the cost of a date before its series has been read', async () => {
  mock.onGet(SERIES).networkError();
  await open(DATE_PAGE);

  expect(await screen.findByText('We could not check whether you can manage this event')).toBeTruthy();
  expect(rows('Where')).not.toEqual([]);
  expect(rows('Cost')).toEqual([]);
});
