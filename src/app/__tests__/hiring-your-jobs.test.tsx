/**
 * The hiring page lists the employer's own jobs (24 Dec 2026). It showed how many roles were open and nothing else, so
 * a job that had closed, or was never published, could be reached from nowhere.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import MockAdapter from 'axios-mock-adapter';
import { router } from 'expo-router';

import { ThemeProvider } from '@/design-system';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import type { EmployerDashboardResponse } from '@/types/jobs-hiring';
import HiringWorkspaceScreen from '../job/hiring';

// The first render loads the whole screen through real hooks.
jest.setTimeout(30000);

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

const DASHBOARD = {
  employerId: '01a0a15f-1c2e-7b44-9d10-6f0e2a4b8c11',
  employerName: 'Rose Hill Kitchens',
  isVerified: false,
  draftCount: 1,
  openCount: 0,
  closedCount: 1,
  filledCount: 0,
  totalApplicationCount: 0,
  activeApplicationCount: 0,
  unviewedApplicationCount: 0,
  staleApplicationCount: 0,
  applicationsByStatus: {},
  upcomingInterviewCount: 0,
  outstandingOfferCount: 0,
  responsiveness: { averageResponseHours: null, ghostingRate: null, offerAcceptanceRate: null, decidedCount: 0 },
  recentJobs: [
    { jobId: 'j1', title: 'Night guard', status: 'Draft', closingAt: null, remainingVacancies: 1 },
    { jobId: 'j2', title: 'Kitchen porter', status: 'Expired', closingAt: '2025-12-03T12:00:00.000Z', remainingVacancies: 1 },
  ],
} as unknown as EmployerDashboardResponse;

let api: MockAdapter;
beforeEach(() => {
  api = new MockAdapter(apiClient);
  api.onGet('/jobs/employers/dashboard').reply(200, { data: DASHBOARD });
  api.onAny().reply(200, { data: { items: [], nextCursor: null, hasMore: false } });
});
afterEach(() => api.restore());

it('names each job, says where it stands, and opens its page', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <HiringWorkspaceScreen />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );

  expect(await screen.findByText('Your jobs', {}, { timeout: 20000 })).toBeTruthy();
  expect(screen.getByText('Draft')).toBeTruthy();
  expect(screen.getByText('Closed 3 Dec 2025')).toBeTruthy();

  fireEvent.press(screen.getByText('Kitchen porter'));
  expect(router.push).toHaveBeenCalledWith('/job/j2');
});
