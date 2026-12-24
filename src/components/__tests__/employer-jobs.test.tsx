/**
 * An employer's newest jobs on the hiring page (24 Dec 2026). A job that had closed was on no list, so the page that
 * puts it back on offer could not be found.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { EmployerJobs } from '@/components/jobs/EmployerJobs';
import type { JobCardResponse, JobStatus } from '@/types/jobs-hiring';

const card = (jobId: string, title: string, status: JobStatus, closingAt: string | null = null) =>
  ({ jobId, title, status, closingAt, remainingVacancies: 1 }) as JobCardResponse;

const FIVE = [
  card('j1', 'Kitchen porter', 'Open'),
  card('j2', 'Night guard', 'Draft'),
  card('j3', 'Gardener', 'Expired', new Date(2025, 11, 3, 17).toISOString()),
  card('j4', 'Cleaner', 'Archived'),
  card('j5', 'Driver', 'Filled'),
];

beforeEach(() => jest.clearAllMocks());

it('names the newest whatever has become of them, and opens each one’s page', () => {
  render(<EmployerJobs recent={FIVE} />);

  for (const line of ['Taking applications', 'Draft', 'Closed 3 Dec 2025', 'Removed', 'Position filled']) {
    expect(screen.getByText(line)).toBeTruthy();
  }
  fireEvent.press(screen.getByText('Gardener'));
  expect(router.push).toHaveBeenCalledWith('/job/j3');
});

it('leads to the others only when there can be more than the dashboard sent', () => {
  const five = render(<EmployerJobs recent={FIVE} />);
  fireEvent.press(screen.getByText('All your jobs'));
  expect(router.push).toHaveBeenCalledWith('/job/mine');
  five.unmount();

  const two = render(<EmployerJobs recent={FIVE.slice(0, 2)} />);
  expect(screen.queryByText('All your jobs')).toBeNull();
  two.unmount();

  render(<EmployerJobs recent={[]} />);
  expect(screen.queryByText('Your jobs')).toBeNull();
});
