/**
 * "No communities" is said only when the membership read says it — 20 Dec 2026.
 *
 * The community context reads the member's memberships as empty whenever that
 * read has not answered. While it was held, because the app believed it was
 * offline, and after it failed, Home invited the member to choose their
 * communities and Community settings said "You have not chosen any communities
 * yet", to members who had. Community settings also drew its privacy switches
 * from the safe defaults, all off, as the member's own whenever their stored
 * settings had not been read. The held-read audit found both screens
 * (`docs/audits/held-reads-audit.md`, a local file), and a fourth sweep with every
 * read failing found the claims still made.
 *
 * The real hooks run against the real API client.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { clearCommunityPersistence } from '@/lib/community/persistence';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import { useCommunityContextStore } from '@/store/community-context';
import CommunitySettingsScreen from '../community/settings';
import HomeScreen from '../(tabs)/index';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads a whole screen through real hooks; it can take longer
// than the default five seconds on a cold run.
jest.setTimeout(30000);

const MEMBERSHIPS_URL = '/communities/me/memberships';
const PREFERENCES_URL = '/communities/preferences/me';

const NO_MEMBERSHIPS = { memberships: [], primaryCommunityId: null, fetchedAt: '2026-12-20T09:00:00Z' };

const PREFERENCES = {
  crossCommunityDiscoveryEnabled: true,
  showPrimaryCommunityOnProfile: true,
  showInterestedCommunitiesOnProfile: false,
  showCommunityRolesOnProfile: false,
  notifications: [],
  preferredContentLanguage: null,
  defaultMembershipVisibility: 'Private',
  isSaved: true,
};

const NONE_CHOSEN = /You have not chosen any communities yet/;
const COMMUNITIES_NOT_LOADED = 'We could not load your communities just now. It is usually a passing problem.';
const SETTINGS_NOT_LOADED = 'We could not load your saved community settings just now. It is usually a passing problem.';
const A_SWITCH = 'Show my main community on my profile';

let mock: MockAdapter;
let client: QueryClient;

beforeEach(async () => {
  mock = new MockAdapter(apiClient);
  // `retryDelay: 0`: the community reads retry once, on purpose, and the test
  // should not wait for it.
  client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } });
  // The directory and the rails the context reads beside the memberships.
  mock.onGet('/communities').reply(200, { data: { items: [], nextCursor: null, hasMore: false, totalCount: null } });
  mock.onGet('/recommendations/communities').reply(200, { data: { items: [] } });
  await clearCommunityPersistence();
  useCommunityContextStore.getState().reset();
  // `status` too: a first request finding it 'unknown' starts a restore, which
  // finds no stored session and signs the member out.
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: 'member-1', accountState: 'DiasporaVerified', residenceCountry: 'GB' } as never,
  });
  setOnline(true);
});

afterEach(() => {
  // Some community reads keep their cache for minutes of their own, and a timer
  // left for that would keep Jest from exiting.
  client.clear();
  mock.restore();
  setOnline(true);
  useAuthStore.setState({ status: 'unknown', isAuthenticated: false, user: null });
});

/** What the app does: the store and React Query's online manager move together. */
function setOnline(online: boolean) {
  useConnectivityStore.setState({ isOnline: online, source: online ? 'assumed' : 'observed', lastSuccessAt: null });
  onlineManager.setOnline(online);
}

function renderScreen(Screen: React.ComponentType) {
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

const asked = (url: string) => mock.history.get.filter((request) => request.url === url).length;

describe('community settings', () => {
  it('says the communities could not be loaded, offers to ask again, and never that none were chosen', async () => {
    mock.onGet(MEMBERSHIPS_URL).networkError();
    mock.onGet(PREFERENCES_URL).reply(200, { data: PREFERENCES });
    renderScreen(CommunitySettingsScreen);

    expect(await screen.findByText(COMMUNITIES_NOT_LOADED)).toBeTruthy();
    expect(screen.queryByText(NONE_CHOSEN)).toBeNull();
    expect(screen.queryByText('Choose communities')).toBeNull();

    const before = asked(MEMBERSHIPS_URL);
    fireEvent.press(screen.getByTestId('community-unavailable-action-error'));
    await waitFor(() => expect(asked(MEMBERSHIPS_URL)).toBeGreaterThan(before));
  });

  it('says the saved settings could not be loaded, and draws no switch from the defaults', async () => {
    mock.onGet(MEMBERSHIPS_URL).reply(200, { data: NO_MEMBERSHIPS });
    mock.onGet(PREFERENCES_URL).networkError();
    renderScreen(CommunitySettingsScreen);

    expect(await screen.findByText(SETTINGS_NOT_LOADED)).toBeTruthy();
    expect(screen.queryByLabelText(A_SWITCH)).toBeNull();
    expect(screen.queryByText('Notifications by community')).toBeNull();

    const before = asked(PREFERENCES_URL);
    fireEvent.press(screen.getByTestId('community-unavailable-action-error'));
    await waitFor(() => expect(asked(PREFERENCES_URL)).toBeGreaterThan(before));
  });

  it('still says none were chosen, and draws the stored switches, once both reads answer', async () => {
    mock.onGet(MEMBERSHIPS_URL).reply(200, { data: NO_MEMBERSHIPS });
    mock.onGet(PREFERENCES_URL).reply(200, { data: PREFERENCES });
    renderScreen(CommunitySettingsScreen);

    expect(await screen.findByText(NONE_CHOSEN)).toBeTruthy();
    // The stored value, which is not the default.
    expect((await screen.findByLabelText(A_SWITCH)).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.queryByText(COMMUNITIES_NOT_LOADED)).toBeNull();
  });

  it('while the reads are held, says nothing about the communities and draws no switch', async () => {
    mock.onGet(MEMBERSHIPS_URL).reply(200, { data: NO_MEMBERSHIPS });
    mock.onGet(PREFERENCES_URL).reply(200, { data: PREFERENCES });
    setOnline(false);
    renderScreen(CommunitySettingsScreen);

    expect(await screen.findByLabelText('Loading your saved community settings')).toBeTruthy();
    expect(screen.queryByText(NONE_CHOSEN)).toBeNull();
    expect(screen.queryByLabelText(A_SWITCH)).toBeNull();
    expect(asked(MEMBERSHIPS_URL)).toBe(0);
  });
});

describe('home', () => {
  const INVITATION = 'Choose your communities';

  it('says the communities could not be loaded, offers to ask again, and does not invite the member to choose', async () => {
    mock.onGet(MEMBERSHIPS_URL).networkError();
    renderScreen(HomeScreen);

    expect(await screen.findByText(COMMUNITIES_NOT_LOADED)).toBeTruthy();
    expect(screen.queryByText(INVITATION)).toBeNull();

    const before = asked(MEMBERSHIPS_URL);
    fireEvent.press(screen.getByTestId('community-unavailable-action-error'));
    await waitFor(() => expect(asked(MEMBERSHIPS_URL)).toBeGreaterThan(before));
  });

  it('still invites a member with no communities to choose some', async () => {
    mock.onGet(MEMBERSHIPS_URL).reply(200, { data: NO_MEMBERSHIPS });
    renderScreen(HomeScreen);

    expect(await screen.findByText(INVITATION)).toBeTruthy();
    expect(screen.queryByText(COMMUNITIES_NOT_LOADED)).toBeNull();
  });

  it('while the read is held, neither invites the member nor says it failed', async () => {
    mock.onGet(MEMBERSHIPS_URL).reply(200, { data: NO_MEMBERSHIPS });
    setOnline(false);
    renderScreen(HomeScreen);

    expect(await screen.findByLabelText('Search services, homes and jobs')).toBeTruthy();
    expect(screen.queryByText(INVITATION)).toBeNull();
    expect(screen.queryByText(COMMUNITIES_NOT_LOADED)).toBeNull();
    expect(asked(MEMBERSHIPS_URL)).toBe(0);
  });
});
