/**
 * "Not available to you" is an answer, and only an answer draws it — 20 Dec 2026.
 *
 * Closing a community, its member list and its moderation queue each gate on
 * the member's capability set, and each drew the refusal whenever the set did
 * not say yes. A capability read that failed does not say yes, so a dropped
 * connection told an owner they could not close their own community. And the
 * set is read only once the community is, so the moderation queue said "Not
 * available to you" on every visit while the community was read
 * (`docs/audits/held-reads-audit.md`, a local file).
 *
 * The real hooks run against the real API client, so the status code decides.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { ThemeProvider } from '@/design-system';
import { capabilityCheck, type CapabilityRead } from '@/lib/community/capability-check';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import CommunityCloseScreen from '../community/[slug]/close';
import CommunityMembersScreen from '../community/[slug]/members';
import CommunityModerationScreen from '../community/[slug]/moderation';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads the whole screen through real hooks; it can take
// longer than the default five seconds on a cold run.
jest.setTimeout(30000);

const SLUG = 'nigerians-in-leeds';
const COMMUNITY = {
  id: '01a05770-33f2-7600-8000-0000000000c1',
  slug: SLUG,
  name: 'Nigerians in Leeds',
  type: 'Diaspora',
  status: 'Active',
  visibility: 'Public',
};
const COMMUNITY_URL = `/communities/${SLUG}`;
const CAPABILITIES_URL = `/communities/${COMMUNITY.id}/capabilities`;

const REFUSAL = 'Not available to you';
/** A reply that never comes: the read stays in flight. */
const never = () => new Promise<never>(() => undefined);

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
  jest.mocked(useLocalSearchParams).mockReturnValue({ slug: SLUG });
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
  // `retryDelay: 0`: these hooks retry a read nothing answered once, on purpose,
  // and the test should not wait a second for it.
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

function givenCommunity() {
  mock.onGet(COMMUNITY_URL).reply(200, { data: COMMUNITY });
}

const SCREENS = [
  {
    name: 'closing a community',
    Screen: CommunityCloseScreen,
    couldNotCheck: 'We could not check whether you can close this community.',
    refusedBy: { canRequestDeletion: false },
  },
  {
    name: 'the member list',
    Screen: CommunityMembersScreen,
    couldNotCheck: 'We could not check whether you can see the member list.',
    refusedBy: { canViewMembers: false },
  },
  {
    name: 'the moderation queue',
    Screen: CommunityModerationScreen,
    couldNotCheck: 'We could not check whether you can see this community’s reports.',
    refusedBy: { canViewModerationQueue: false },
  },
];

describe.each(SCREENS)('$name', ({ Screen, couldNotCheck, refusedBy }) => {
  it('says it could not check when the capability read fails, offers Try again, and never refuses', async () => {
    givenCommunity();
    mock.onGet(CAPABILITIES_URL).networkError();
    renderScreen(Screen);

    expect(await screen.findByText(couldNotCheck)).toBeTruthy();
    expect(screen.getByText('That did not load')).toBeTruthy();
    expect(screen.queryByText(REFUSAL)).toBeNull();

    // Try again asks for the capability set again, and draws what it says.
    mock.onGet(CAPABILITIES_URL).reply(200, { data: { communityId: COMMUNITY.id, ...refusedBy } });
    const asked = mock.history.get.filter((request) => request.url === CAPABILITIES_URL).length;
    fireEvent.press(screen.getByLabelText('Try again'));

    expect(await screen.findByText(REFUSAL)).toBeTruthy();
    expect(mock.history.get.filter((request) => request.url === CAPABILITIES_URL).length).toBeGreaterThan(asked);
  });

  it('refuses when the capability set was read and says no', async () => {
    givenCommunity();
    mock.onGet(CAPABILITIES_URL).reply(200, { data: { communityId: COMMUNITY.id, ...refusedBy } });
    renderScreen(Screen);

    expect(await screen.findByText(REFUSAL)).toBeTruthy();
    expect(screen.queryByText(couldNotCheck)).toBeNull();
  });

  it('refuses when the capability read is refused with a 403', async () => {
    givenCommunity();
    mock.onGet(CAPABILITIES_URL).reply(403, { title: 'Forbidden', status: 403 });
    renderScreen(Screen);

    expect(await screen.findByText(REFUSAL)).toBeTruthy();
    expect(screen.queryByText(couldNotCheck)).toBeNull();
  });

  it('says it could not check when the community read fails, and never refuses', async () => {
    mock.onGet(COMMUNITY_URL).networkError();
    renderScreen(Screen);

    expect(await screen.findByText(couldNotCheck)).toBeTruthy();
    expect(screen.queryByText(REFUSAL)).toBeNull();
    expect(mock.history.get.filter((request) => request.url === CAPABILITIES_URL)).toHaveLength(0);
  });

  it('says the community is gone only on a 404', async () => {
    mock.onGet(COMMUNITY_URL).reply(404, { title: 'Not found', status: 404 });
    renderScreen(Screen);

    expect(await screen.findByText('We could not find that community')).toBeTruthy();
    expect(screen.queryByText(REFUSAL)).toBeNull();
  });

  it('is loading, not refusing, while the community is still being read', async () => {
    mock.onGet(COMMUNITY_URL).reply(never);
    renderScreen(Screen);

    await waitFor(() => expect(mock.history.get.some((request) => request.url === COMMUNITY_URL)).toBe(true));
    expect(screen.getByTestId('community-loading-panel')).toBeTruthy();
    expect(screen.queryByText(REFUSAL)).toBeNull();
  });
});

describe('capabilityCheck', () => {
  const read = (overrides: Partial<CapabilityRead> = {}): CapabilityRead => ({
    data: undefined,
    isError: false,
    error: null,
    fetchStatus: 'fetching',
    ...overrides,
  });
  const community = read({ data: { id: 'c1' }, fetchStatus: 'idle' });

  it('is answered only once the capability set has been read', () => {
    expect(capabilityCheck(community, read({ data: { canViewMembers: false }, fetchStatus: 'idle' }))).toBe('answered');
    expect(capabilityCheck(community, read())).toBe('loading');
    expect(capabilityCheck(community, read({ fetchStatus: 'paused' }))).toBe('loading');
    expect(capabilityCheck(read(), read({ fetchStatus: 'idle' }))).toBe('loading');
  });

  it('reads a failure by what it established: gone, refused, or nothing', () => {
    const failed = (error: object) => read({ isError: true, error, fetchStatus: 'idle' });

    expect(capabilityCheck(community, failed({ kind: 'network' }))).toBe('error');
    expect(capabilityCheck(community, failed({ kind: 'server', httpStatus: 500 }))).toBe('error');
    expect(capabilityCheck(community, failed({ kind: 'forbidden', httpStatus: 403 }))).toBe('forbidden');
    expect(capabilityCheck(community, failed({ kind: 'notFound', httpStatus: 404 }))).toBe('not-found');
    expect(capabilityCheck(community, failed({ kind: 'refused', httpStatus: 410 }))).toBe('not-found');
    expect(capabilityCheck(failed({ kind: 'timeout' }), read({ fetchStatus: 'idle' }))).toBe('error');
  });

  it('refuses a member who was never asked about, because nobody is signed in', () => {
    expect(capabilityCheck(community, read({ fetchStatus: 'idle' }))).toBe('forbidden');
  });
});
