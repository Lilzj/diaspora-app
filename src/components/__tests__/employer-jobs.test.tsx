/**
 * An employer's own jobs on the hiring page (24 Dec 2026). A job that had closed was on no list, so the page that puts
 * it back on offer could not be found.
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import MockAdapter from 'axios-mock-adapter';
import { router } from 'expo-router';

import { EmployerJobs } from '@/components/jobs/EmployerJobs';
import { apiClient } from '@/lib/transport/apiClient';
import type { JobCardResponse, JobStatus } from '@/types/jobs-hiring';

const EMPLOYER = '01a0a15f-1c2e-7b44-9d10-6f0e2a4b8c11';

const card = (jobId: string, title: string, status: JobStatus, closingAt: string | null = null) =>
  ({ jobId, title, status, closingAt, remainingVacancies: 1 }) as JobCardResponse;

const FIVE = [
  card('j1', 'Kitchen porter', 'Open'),
  card('j2', 'Night guard', 'Draft'),
  card('j3', 'Gardener', 'Expired', new Date(2025, 11, 3, 17).toISOString()),
  card('j4', 'Cleaner', 'Archived'),
  card('j5', 'Driver', 'Filled'),
];

let api: MockAdapter;
beforeEach(() => {
  jest.clearAllMocks();
  api = new MockAdapter(apiClient);
});
afterEach(() => api.restore());

function renderJobs(recent: JobCardResponse[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <EmployerJobs employerId={EMPLOYER} recent={recent} />
    </QueryClientProvider>
  );
}

it('lists the newest whatever has become of them, and opens each one’s page', () => {
  renderJobs(FIVE);

  expect(screen.getByText('Taking applications')).toBeTruthy();
  expect(screen.getByText('Draft')).toBeTruthy();
  expect(screen.getByText('Closed 3 Dec 2025')).toBeTruthy();
  expect(screen.getByText('Removed')).toBeTruthy();
  expect(screen.getByText('Position filled')).toBeTruthy();

  fireEvent.press(screen.getByText('Gardener'));
  expect(router.push).toHaveBeenCalledWith('/job/j3');
});

it('fetches the older ones on "Show more jobs", closed ones too, and lists none twice', async () => {
  api.onPost('/jobs/search').reply((config) =>
    JSON.parse(config.data as string).cursor === null
      ? [200, { data: { items: [FIVE[0], FIVE[2], card('j6', 'Cook', 'Expired')], nextCursor: 'c2', hasMore: true } }]
      : [200, { data: { items: [card('j7', 'Tailor', 'Expired')], nextCursor: null, hasMore: false } }]
  );
  renderJobs(FIVE);
  expect(api.history.post).toHaveLength(0);

  fireEvent.press(screen.getByText('Show more jobs'));
  expect(await screen.findByText('Cook')).toBeTruthy();
  expect(JSON.parse(api.history.post[0].data as string)).toMatchObject({ employerId: EMPLOYER, openOnly: false });
  expect(screen.getAllByText('Kitchen porter')).toHaveLength(1);

  fireEvent.press(await screen.findByText('Show more jobs'));
  expect(await screen.findByText('Tailor')).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('Show more jobs')).toBeNull());
});

it('keeps the list and offers to try again when the older ones do not load', async () => {
  api.onPost('/jobs/search').networkErrorOnce();
  api.onPost('/jobs/search').networkErrorOnce();
  api.onPost('/jobs/search').reply(200, { data: { items: [card('j6', 'Cook', 'Expired')], nextCursor: null, hasMore: false } });
  renderJobs(FIVE);

  fireEvent.press(screen.getByText('Show more jobs'));
  expect(await screen.findByText('Try again')).toBeTruthy();
  expect(screen.getByText('Gardener')).toBeTruthy();

  fireEvent.press(screen.getByText('Try again'));
  expect(await screen.findByText('Cook')).toBeTruthy();
  expect(screen.queryByText('Try again')).toBeNull();
});

it('offers no more when the dashboard sent all there are, and draws nothing for an employer with none', () => {
  const few = renderJobs(FIVE.slice(0, 2));
  expect(screen.queryByText('Show more jobs')).toBeNull();
  few.unmount();

  renderJobs([]);
  expect(screen.queryByText('Your jobs')).toBeNull();
});
