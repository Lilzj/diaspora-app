/**
 * An organiser who calls off a series, or one date of it, finds out whether that happened —
 * 24 Dec 2026.
 *
 * "Cancel the whole series" and "Cancel just this date" said nothing when the server refused or
 * nobody answered, and the page stayed as it was. Without a connection both were held, and sent
 * whenever there was one again: everybody going was told then, perhaps hours later.
 *
 * Only the network is stubbed, and what it holds changes when it is told to cancel.
 */
// First, to keep the stand-in `jest.setup.js` has for it: see `event-series-edit.test.tsx`.
import 'react-native-reanimated';
import { onlineManager, type QueryClient } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { Text } from 'react-native';
import { router, Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { apiClient } from '@/lib/transport/apiClient';
import { newClient, refusal, resetSession, signIn, Surroundings } from './support/community-life';
import { aDate, aSeries } from './support/event-series';
import OccurrenceScreen from '../community-life/occurrence/[id]';
import SeriesDetailScreen from '../community-life/series/[id]';

jest.unmock('expo-router');

// The first render draws a whole screen through real hooks.
jest.setTimeout(60000);

const SERIES = `/community-life/events/series/${aSeries.seriesId}`;
const DATE = `/community-life/events/occurrences/${aDate.occurrenceId}`;

let queries: QueryClient;

const routes = {
  _layout: () => (
    <Surroundings queries={queries}>
      <Stack screenOptions={{ headerShown: false }} />
    </Surroundings>
  ),
  'community-life/series/[id]': SeriesDetailScreen,
  'community-life/occurrence/[id]': OccurrenceScreen,
  elsewhere: () => <Text>Another page</Text>,
};

let mock: MockAdapter;
let consoleError: jest.SpyInstance;
/** What the server holds. */
let series: typeof aSeries;
let date: typeof aDate;

beforeEach(() => {
  series = aSeries;
  date = aDate;
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  signIn();
  queries = newClient();

  mock = new MockAdapter(apiClient);
  mock.onGet(SERIES).reply(() => [200, { data: series }]);
  mock.onGet(`${SERIES}/occurrences`).reply(200, { data: { items: [], nextCursor: null, hasMore: false } });
  mock.onGet(DATE).reply(() => [200, { data: date }]);
});

afterEach(() => {
  onlineManager.setOnline(true);
  mock.restore();
  consoleError.mockRestore();
  resetSession();
});

const PAGES = [
  {
    page: 'the page of a series',
    thing: 'series',
    address: `/community-life/series/${aSeries.seriesId}`,
    button: 'Cancel the whole series',
    confirm: 'Cancel series',
    request: () => mock.onDelete(SERIES),
    asked: () => mock.history.delete,
    /** Cancels it on the server, and gives the answer that says so. */
    cancel: (): [number, unknown] => {
      series = { ...series, status: 'Cancelled' };
      return [200, { data: series }];
    },
    refused: 'That repeating event cannot move to that state from where it is.',
    code: 'community-life.series.transition-invalid',
  },
  {
    page: 'the page of one date',
    thing: 'date',
    address: `/community-life/occurrence/${aDate.occurrenceId}`,
    button: 'Cancel just this date',
    confirm: 'Cancel this date',
    request: () => mock.onPut(DATE),
    asked: () => mock.history.put,
    cancel: (): [number, unknown] => {
      date = { ...date, status: 'Cancelled' };
      return [200, { data: date }];
    },
    refused: 'Too many dates have been removed from that repeating event.',
    code: 'community-life.series.exception-limit',
  },
];

/** Answers that do not say whether anything was cancelled. */
const SAYS_NOTHING: [situation: string, answer: () => Promise<[number, unknown]>][] = [
  ['nobody answers', () => Promise.reject(new AxiosError('Network Error', AxiosError.ERR_NETWORK))],
  ['the request breaks off for a reason nobody foresaw', () => Promise.reject(new Error('Aborted'))],
  ['the server fails', async () => [503, {}]],
  ['the answer cannot be read', async () => [200, null]],
];

const press = async (name: string) => fireEvent.press(await screen.findByRole('button', { name }));

describe.each(PAGES)('$page', ({ thing, address, button, confirm, request, asked, cancel, refused, code }) => {
  const NOT_CANCELLED = `The ${thing} was not cancelled`;
  const UNKNOWN = `We cannot tell whether the ${thing} was cancelled`;

  /** Opens it, presses the button and says yes. */
  async function pressCancel() {
    // Whatever else a screen asks for is not there.
    mock.onAny().reply(404, {});
    await renderRouter(routes, { initialUrl: address });
    await press(button);
    await press(confirm);
  }
  const isOffered = () => screen.queryByRole('button', { name: button }) !== null;

  it('says that it is cancelled once it is', async () => {
    request().reply(cancel);
    await pressCancel();

    await waitFor(() => expect(isOffered()).toBe(false));
    expect(screen.getAllByText('Cancelled')).not.toEqual([]);
    expect(screen.queryByText(NOT_CANCELLED)).toBeNull();
    expect(screen.queryByText(UNKNOWN)).toBeNull();
  });

  it('says why it was refused, in the server’s words', async () => {
    request().reply(409, refusal(code, refused));
    await pressCancel();

    expect(await screen.findByText(NOT_CANCELLED)).toBeTruthy();
    expect(screen.getByText(refused)).toBeTruthy();
    await press('OK');
    expect(isOffered()).toBe(true);
  });

  it('says so when the server gives no reason, and does not talk of payments', async () => {
    request().reply(403, refusal('platform.forbidden', 'You do not have permission to do that.'));
    await pressCancel();

    expect(await screen.findByText(NOT_CANCELLED)).toBeTruthy();
    expect(screen.getByText('Nothing has changed, and nobody has been told. Try again in a moment.')).toBeTruthy();
    expect(screen.queryByText(/payment/i)).toBeNull();
  });

  it.each(SAYS_NOTHING)('says that it may be cancelled when %s, and finds out', async (_situation, answer) => {
    // It was cancelled all the same.
    request().reply(() => {
      cancel();
      return answer();
    });
    await pressCancel();

    expect(await screen.findByText(UNKNOWN)).toBeTruthy();
    expect(screen.queryByText(NOT_CANCELLED)).toBeNull();
    // The page is read again without being asked to.
    await waitFor(() => expect(isOffered()).toBe(false));
    expect(screen.getAllByText('Cancelled')).not.toEqual([]);
  });

  it('is sent now or not at all, when the phone knows it has no connection', async () => {
    request().networkError();
    onlineManager.setOnline(false);
    await pressCancel();

    expect(await screen.findByText(UNKNOWN)).toBeTruthy();
    expect(asked()).toHaveLength(1);

    request().reply(cancel);
    act(() => onlineManager.setOnline(true));
    // Long enough for one that was held to have gone.
    await expect(waitFor(() => expect(asked()).toHaveLength(2), { timeout: 500 })).rejects.toThrow();
  });

  it('says so to somebody who has gone to another page by then', async () => {
    let answer = () => {};
    request().reply(
      () => new Promise((resolve) => (answer = () => resolve([409, refusal(code, refused)])))
    );
    await pressCancel();
    await waitFor(() => expect(asked()).toHaveLength(1));

    act(() => router.replace('/elsewhere'));
    expect(await screen.findByText('Another page')).toBeTruthy();
    answer();

    expect(await screen.findByText(NOT_CANCELLED)).toBeTruthy();
    expect(screen.getByText(refused)).toBeTruthy();
  });
});

it('shows on the page of the series, too, that a date nobody answered about is cancelled', async () => {
  mock
    .onGet(`${SERIES}/occurrences`)
    .reply(() => [200, { data: { items: [date], nextCursor: null, hasMore: false } }]);
  mock.onPut(DATE).reply(() => {
    date = { ...date, status: 'Cancelled' };
    return Promise.reject(new AxiosError('Network Error', AxiosError.ERR_NETWORK));
  });
  mock.onAny().reply(404, {});
  await renderRouter(routes, { initialUrl: `/community-life/series/${aSeries.seriesId}` });
  expect(await screen.findByText('Upcoming (1)')).toBeTruthy();

  fireEvent.press(screen.getByRole('button', { name: /3 of 40 places taken/ }));
  await press('Cancel just this date');
  await press('Cancel this date');
  await press('OK');
  act(() => router.back());

  expect(await screen.findByText('Cancelled (1)')).toBeTruthy();
  expect(screen.getByText('Upcoming (0)')).toBeTruthy();
});
