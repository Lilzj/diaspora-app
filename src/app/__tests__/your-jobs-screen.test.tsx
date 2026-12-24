/**
 * All of an employer's jobs on one page (24 Dec 2026), through the real hooks: the dashboard's newest few, and the job
 * search for every other one, also what was never published or was removed.
 */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FlashList } from '@shopify/flash-list';
import MockAdapter from 'axios-mock-adapter';
import { router } from 'expo-router';

import { ThemeProvider } from '@/design-system';
import { apiClient } from '@/lib/transport/apiClient';
import type { JobCardResponse, JobStatus } from '@/types/jobs-hiring';
import YourJobsScreen from '../job/mine';

// The first render loads the whole screen through real hooks.
jest.setTimeout(30000);
const PATIENT = { timeout: 10000 };

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const EMPLOYER = '01a0a15f-1c2e-7b44-9d10-6f0e2a4b8c11';

const card = (jobId: string, title: string, status: JobStatus) =>
  ({ jobId, title, status, closingAt: null, remainingVacancies: 1 }) as JobCardResponse;
const RECENT = [card('j1', 'Night guard', 'Draft'), card('j2', 'Kitchen porter', 'Open')];

let api: MockAdapter;
beforeEach(() => {
  jest.clearAllMocks();
  api = new MockAdapter(apiClient);
});
afterEach(() => api.restore());

const dashboard = (recentJobs: JobCardResponse[]) =>
  api.onGet('/jobs/employers/dashboard').reply(200, { data: { employerId: EMPLOYER, recentJobs } });
const page = (items: JobCardResponse[], nextCursor: string | null = null) => ({
  data: { items, nextCursor, hasMore: nextCursor !== null },
});

function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <YourJobsScreen />
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

/** The titles the list was handed. It draws only the rows that fit, and a test has no height to fit them in. */
const titles = () => (screen.UNSAFE_getByType(FlashList).props.data as JobCardResponse[]).map((job) => job.title);

it('has the newest first and every other job after them, whatever has become of it, and none twice', async () => {
  dashboard(RECENT);
  api.onPost('/jobs/search').reply((config) =>
    JSON.parse(config.data as string).cursor === null
      ? [200, page([RECENT[1], card('j3', 'Gardener', 'Expired')], 'c2')]
      : [200, page([card('j4', 'Cook', 'Archived'), card('j5', 'Driver', 'Draft')])]
  );
  open();

  fireEvent.press(await screen.findByText('Show more jobs', {}, PATIENT));
  await waitFor(
    () => expect(titles()).toEqual(['Night guard', 'Kitchen porter', 'Gardener', 'Cook', 'Driver']),
    PATIENT
  );
  expect(screen.queryByText('Show more jobs')).toBeNull();
  expect(JSON.parse(api.history.post[0].data as string)).toMatchObject({ employerId: EMPLOYER, openOnly: false });
});

it('keeps the newest when the others do not load, says so and tries again', async () => {
  dashboard(RECENT);
  // Down until it is said to be up: the hooks ask again by themselves.
  let isDown = true;
  api.onPost('/jobs/search').reply(() => (isDown ? [500, {}] : [200, page([card('j3', 'Gardener', 'Expired')])]));
  open();

  const again = await screen.findByText('Try again', {}, PATIENT);
  expect(titles()).toEqual(['Night guard', 'Kitchen porter']);
  isDown = false;
  fireEvent.press(again);
  await waitFor(() => expect(titles()).toEqual(['Night guard', 'Kitchen porter', 'Gardener']), PATIENT);
  expect(screen.queryByText('Try again')).toBeNull();
});

it('does not say "No jobs yet" when nobody answered', async () => {
  let isDown = true;
  api
    .onGet('/jobs/employers/dashboard')
    .reply(() => (isDown ? [500, {}] : [200, { data: { employerId: EMPLOYER, recentJobs: [] } }]));
  api.onPost('/jobs/search').reply(200, page([]));
  open();

  expect(await screen.findByText('We could not load your jobs', {}, PATIENT)).toBeTruthy();
  expect(screen.queryByText('No jobs yet')).toBeNull();
  isDown = false;
  fireEvent.press(screen.getByText('Try again'));
  expect(await screen.findByText('No jobs yet', {}, PATIENT)).toBeTruthy();
});

it('never searches without an employer, which would list everybody’s jobs as theirs', async () => {
  api.onGet('/jobs/employers/dashboard').reply(404, { code: 'jobs.employer.not-found' });
  api.onPost('/jobs/search').reply(200, page([card('x', 'Somebody else’s job', 'Open')]));
  open();

  expect(await screen.findByText('No jobs yet', {}, PATIENT)).toBeTruthy();
  const { refreshControl } = screen.UNSAFE_getByType(FlashList).props as unknown as {
    refreshControl: React.ReactElement<{ onRefresh: () => Promise<void> }>;
  };
  await act(async () => void (await refreshControl.props.onRefresh()));

  expect(api.history.post).toHaveLength(0);
  expect(router.push).not.toHaveBeenCalled();
});
