/**
 * "No hiring workspace" is an answer, not a failure — 11 Dec 2026.
 *
 * The hiring screen drew one panel for two different facts: the server saying
 * this member has no employer (its 404 `jobs.employer.not-found`), and a read
 * that nothing answered. So a dropped connection told an employer they had no
 * workspace and offered to register another employer. And when the 404 did
 * arrive, the panel printed the server's "That employer does not exist." about
 * an employer the member never named.
 *
 * The real hook runs against the real API client, so the status code is what
 * decides.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import HiringWorkspaceScreen from '../job/hiring';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads the whole screen through real hooks; it can take
// longer than the default five seconds on a cold run.
jest.setTimeout(30000);

const DASHBOARD_URL = '/jobs/employers/dashboard';

let mock: MockAdapter;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  setOnline(true);
});

afterEach(() => {
  mock.restore();
  setOnline(true);
});

function setOnline(online: boolean) {
  useConnectivityStore.setState({ isOnline: online, source: online ? 'assumed' : 'observed', lastSuccessAt: null });
  onlineManager.setOnline(online);
}

function renderWorkspace() {
  // `retryDelay: 0`: the hook retries a failure that nothing answered once, on
  // purpose, and the test should not wait a second for it.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } });

  return render(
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
}

it('says a member with no employer has no hiring workspace, offers to register one, and no retry', async () => {
  mock.onGet(DASHBOARD_URL).reply(404, {
    title: 'Not found',
    status: 404,
    code: 'jobs.employer.not-found',
    detail: 'That employer does not exist.',
  });
  renderWorkspace();

  expect(await screen.findByText('No hiring workspace')).toBeTruthy();
  expect(screen.getByText(/You are not a member of an employer on this platform/)).toBeTruthy();
  expect(screen.getByText('Register an employer')).toBeTruthy();
  expect(screen.queryByText('Try again')).toBeNull();
  expect(screen.queryByText('That employer does not exist.')).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('while the read is held, says the app is offline, offers nothing, and opens by itself', async () => {
  mock.onGet(DASHBOARD_URL).reply(404, { title: 'Not found', status: 404, code: 'jobs.employer.not-found' });
  setOnline(false);
  renderWorkspace();

  expect(screen.getByText('You are offline')).toBeTruthy();
  expect(screen.queryByText('No hiring workspace')).toBeNull();
  expect(screen.queryByText('Register an employer')).toBeNull();
  expect(mock.history.get.filter((request) => request.url === DASHBOARD_URL)).toHaveLength(0);

  await act(async () => {
    setOnline(true);
  });

  expect(await screen.findByText('No hiring workspace')).toBeTruthy();
});

it.each([
  ['no response at all', () => mock.onGet(DASHBOARD_URL).networkError()],
  ['a server failure', () => mock.onGet(DASHBOARD_URL).reply(500, {})],
])('says it could not load the workspace after %s, and offers only to try again', async (_case, answer) => {
  answer();
  renderWorkspace();

  expect(await screen.findByText('We could not load your hiring workspace')).toBeTruthy();
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(screen.queryByText('No hiring workspace')).toBeNull();
  // Not over a failure it cannot see past: the member may have an employer.
  expect(screen.queryByText('Register an employer')).toBeNull();

  const asked = mock.history.get.filter((request) => request.url === DASHBOARD_URL).length;
  fireEvent.press(screen.getByText('Try again'));
  await waitFor(() =>
    expect(mock.history.get.filter((request) => request.url === DASHBOARD_URL).length).toBeGreaterThan(asked)
  );
});
