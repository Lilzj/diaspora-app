/**
 * "You need an organisation" is an answer, and only an answer draws it — 20 Dec 2026.
 *
 * A poll is asked, and a volunteer opportunity posted, by one of the member's
 * organisations, so both forms read that list first. A read that failed came
 * back as no organisations, and the form told somebody who runs one to register
 * an organisation (`docs/audits/held-reads-audit.md`, a local file).
 *
 * The real hook runs against the real API client.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import CreatePollScreen from '../community-life/poll/create';
import CreateOpportunityScreen from '../community-life/volunteer/create';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads the whole screen through real hooks; it can take
// longer than the default five seconds on a cold run.
jest.setTimeout(30000);

const ORGANISATIONS_URL = '/communities/organizations/me';
const ORGANISATION_ID = '01a05770-33f2-7600-8000-0000000000d1';
const ORGANISATION = {
  organizationId: ORGANISATION_ID,
  name: 'Leeds Nigerian Association',
  role: 'Administrator',
  membershipId: '01a05770-33f2-7600-8000-0000000000d2',
  isVerified: true,
  capabilities: {
    organizationId: ORGANISATION_ID,
    role: 'Administrator',
    canManageMembers: true,
    canApproveMembers: true,
    canManageTiers: true,
    canManageEvents: true,
    canManageCampaigns: true,
    canManageVolunteers: true,
    canManagePolls: true,
    canPublishAnnouncements: true,
    canViewAnalytics: true,
    canViewFinancials: true,
  },
};

const NO_ORGANISATION = 'You need an organisation';
const REGISTER = 'Register an organisation';

let mock: MockAdapter;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  setOnline(true);
  // `status` as well: an unknown status starts the keystore restore on the first
  // request, which finds no session and signs the member out mid-test.
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: 'member-1', accountState: 'DiasporaVerified' } as never,
  });
});

afterEach(() => {
  mock.restore();
  setOnline(true);
});

function setOnline(online: boolean) {
  useConnectivityStore.setState({ isOnline: online, source: online ? 'assumed' : 'observed', lastSuccessAt: null });
  onlineManager.setOnline(online);
}

function renderScreen(Screen: React.ComponentType) {
  // `retryDelay: 0`: the hook retries a read nothing answered, on purpose, and
  // the test should not wait for it.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } });

  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <Screen />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

describe.each([
  {
    name: 'creating a poll',
    Screen: CreatePollScreen,
    couldNotCheck: 'We could not check whether you can create a poll',
    form: 'Asking as',
  },
  {
    name: 'posting a volunteer opportunity',
    Screen: CreateOpportunityScreen,
    couldNotCheck: 'We could not check whether you can post an opportunity',
    form: 'Posting as',
  },
])('$name', ({ Screen, couldNotCheck, form }) => {
  it('says it could not check when the organisations read fails, offers Try again, and never refuses', async () => {
    mock.onGet(ORGANISATIONS_URL).networkError();
    renderScreen(Screen);

    expect(await screen.findByText(couldNotCheck)).toBeTruthy();
    expect(screen.getByText(/Your organisations could not be loaded/)).toBeTruthy();
    expect(screen.queryByText(NO_ORGANISATION)).toBeNull();
    expect(screen.queryByText(REGISTER)).toBeNull();

    // Try again asks again, and the answer is drawn.
    mock.onGet(ORGANISATIONS_URL).reply(200, { data: [ORGANISATION] });
    fireEvent.press(screen.getByText('Try again'));

    expect(await screen.findByText(form)).toBeTruthy();
    expect(screen.getByText(ORGANISATION.name)).toBeTruthy();
    expect(screen.queryByText(couldNotCheck)).toBeNull();
  });

  it('says the member needs an organisation when the list was read and is empty', async () => {
    mock.onGet(ORGANISATIONS_URL).reply(200, { data: [] });
    renderScreen(Screen);

    expect(await screen.findByText(NO_ORGANISATION)).toBeTruthy();
    expect(screen.getByText(REGISTER)).toBeTruthy();
    expect(screen.queryByText(couldNotCheck)).toBeNull();
  });
});
