/**
 * What is cancelled is shown as cancelled everywhere (25 Dec 2026).
 *
 * Each date of a series is an event too, and the app keeps those apart from the series. Calling off
 * a series, or one date of it, had only the series read again: the page of the event, the lists, the
 * hub and the calendar went on showing it as going ahead.
 */
import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import MockAdapter from 'axios-mock-adapter';

import { communityLifeKeys } from '@/lib/api/community-life-api';
import { communityProgrammeKeys } from '@/lib/api/community-programme-api';
import { apiClient } from '@/lib/transport/apiClient';
import { useCancelSeries, useUpdateOccurrence } from '../community-life';

const SERIES = '01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d01';
const DATE = '01a2f3c4-7b1e-7c52-9d10-3f5a6b7c8d02';

/** Everywhere else that one date is shown. */
const SHOWN = {
  'the page of the event': communityLifeKeys.event(DATE),
  'a list of events': communityLifeKeys.events({ cityName: 'Leeds' }),
  'the calendar': communityLifeKeys.calendar('Leeds'),
  'what somebody is going to': communityLifeKeys.myRsvps(true),
  'what is coming up, on the hub': communityLifeKeys.hubUpcoming('GB'),
  'what is near, on the hub': communityLifeKeys.hubNearby('none', 'Leeds'),
  'the dates of the series': communityProgrammeKeys.seriesOccurrences(SERIES),
};

let api: MockAdapter;
let client: QueryClient;

beforeEach(() => {
  api = new MockAdapter(apiClient);
  client = new QueryClient();
  Object.values(SHOWN).forEach((queryKey) => client.setQueryData(queryKey, 'as it was'));
});

afterEach(() => {
  api.restore();
  client.clear();
});

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);

/** The places that will be read again. */
const readAgain = () =>
  Object.entries(SHOWN)
    .filter(([, queryKey]) => client.getQueryState(queryKey)?.isInvalidated)
    .map(([place]) => place);

it('has every place read again once a series is cancelled', async () => {
  api.onDelete(`/community-life/events/series/${SERIES}`).reply(200, {
    data: {
      seriesId: SERIES,
      title: 'Tuesday drop-in',
      status: 'Cancelled',
      recurrence: { frequency: 'Weekly', interval: 1, endKind: 'Never', exceptions: [] },
      startDate: '2027-03-02',
      startTime: '19:00:00',
      durationMinutes: 120,
      timeZoneId: 'Europe/London',
      location: { countryCode: 'GB', cityName: 'Leeds', displayName: 'Leeds' },
    },
  });
  const { result } = renderHook(useCancelSeries, { wrapper });
  expect(readAgain()).toEqual([]);

  act(() => result.current.mutate({ seriesId: SERIES }));

  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(readAgain()).toEqual(Object.keys(SHOWN));
});

it('has every place read again once one date is cancelled', async () => {
  api.onPut(`/community-life/events/occurrences/${DATE}`).reply(200, {
    data: {
      occurrenceId: DATE,
      seriesId: SERIES,
      title: 'Tuesday drop-in',
      status: 'Cancelled',
      startsAt: '2027-03-02T19:00:00+00:00',
      endsAt: '2027-03-02T21:00:00+00:00',
      timeZoneId: 'Europe/London',
      location: { countryCode: 'GB', cityName: 'Leeds', displayName: 'Leeds' },
      capacity: { maximum: 40, goingCount: 3, isFull: false },
    },
  });
  const { result } = renderHook(useUpdateOccurrence, { wrapper });
  expect(readAgain()).toEqual([]);

  act(() => result.current.mutate({ occurrenceId: DATE, request: { status: 'Cancelled' } }));

  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(readAgain()).toEqual(Object.keys(SHOWN));
});
