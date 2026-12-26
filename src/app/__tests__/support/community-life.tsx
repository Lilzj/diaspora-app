/**
 * What the tests of Community Life's screens share. Each runs a real screen, with the real API
 * client, error mapping, alerts and query defaults. Only the network is stubbed.
 */
import React from 'react';
import type MockAdapter from 'axios-mock-adapter';
import { render } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { NotificationProvider } from '@/providers/notification-provider';
import { queryDefaults } from '@/providers/query-defaults';
import { useAuthStore, type User } from '@/store/auth';
import type { OrganizationMembershipRole, OrganizationMembershipWire } from '@/types/community-life';

export const ORG_ID = '7c1e0f9a-2b7c-4d1a-9a55-0b6d2f4e4f1c';
export const ORGANISATION = `/community-life/organizations/${ORG_ID}`;
export const MEMBERS = `${ORGANISATION}/members`;
export const MINE = '/community-life/memberships/mine';

/** Whoever holds the phone. */
export const ME = '615f0ef5-b9f3-4386-9752-4732894183e7';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

/** One person's membership, as the server writes it. */
export const membership = (over: Partial<OrganizationMembershipWire> = {}): OrganizationMembershipWire => ({
  membershipId: '01a29d50-2e93-7749-82fd-7bddd068e19b',
  organizationId: ORG_ID,
  memberUserId: '9b0c7a52-14c5-4c0f-8a55-2f0f7a1f0b11',
  displayName: 'Kwame Mensah',
  status: 'Active',
  role: 'Member',
  requestMessage: null,
  requestedAt: '2026-12-20T09:00:00+00:00',
  joinedAt: '2026-12-20T09:00:00+00:00',
  ...over,
});

export const listOf = (items: OrganizationMembershipWire[]) => ({
  data: { items, nextCursor: null, hasMore: false },
});

/** What the server gives each role in an organisation. An Organizer is the least that runs events. */
function capabilities(organizationId: string, name: OrganizationMembershipRole | null) {
  const administers = name === 'Owner' || name === 'Administrator';
  const organises = administers || name === 'Organizer';
  const moderates = organises || name === 'Moderator';
  return {
    organizationId,
    role: name,
    canManageMembers: administers,
    canApproveMembers: administers,
    canManageTiers: administers,
    canManageEvents: organises,
    canManageCampaigns: administers,
    canManageVolunteers: organises,
    canManagePolls: moderates,
    canPublishAnnouncements: moderates,
    canViewAnalytics: organises,
    canViewFinancials: administers,
  };
}

/** Where the server says what the reader's role at `ORG_ID` lets them do. `role` is what it answers. */
export const CAPABILITIES = `/communities/organizations/${ORG_ID}/capabilities`;

/** What the server answers about a role at `ORG_ID`. */
export const role = (name: OrganizationMembershipRole | null) => ({ data: capabilities(ORG_ID, name) });

/** Where the server lists the organisations `ME` belongs to. */
export const MY_ORGANISATIONS = '/communities/organizations/me';

/** One of them, as the server lists it. `eventsBlockedBy` is what stops an event for it: a draft, for one. */
export const belonging = (
  organizationId: string,
  name: string,
  as: OrganizationMembershipRole,
  eventsBlockedBy: string | null = null
) => ({
  organizationId,
  name,
  logoMediaId: null,
  role: as,
  membershipId: `membership-${organizationId}`,
  isVerified: true,
  eventsBlockedBy,
  capabilities: capabilities(organizationId, as),
});

/** The body of a refusal, as the platform writes one: `code` for the app, `detail` for the person. */
export const refusal = (code: string, detail: string) => ({ title: 'Refused', code, detail });

/**
 * Answers the member list from these people, and gives them back so that a test's own answers can
 * change them: what the screen shows after a decision is then what it read, not what it assumed.
 */
export function serveMembers(mock: MockAdapter, people: OrganizationMembershipWire[]) {
  mock
    .onGet(MEMBERS)
    .reply(({ params }) => [
      200,
      listOf(
        people.filter(
          (person) =>
            person.status === params.status && (params.minimumRole !== 'Owner' || person.role === 'Owner')
        )
      ),
    ]);
  return people;
}

/** What the server lists of somebody's own. A membership that was declined, left or removed is not there. */
const ON_MY_LIST: OrganizationMembershipWire['status'][] = ['Active', 'Requested', 'Invited', 'Lapsed'];

/**
 * Answers the reader's own list from these memberships, and gives them back as `serveMembers` does:
 * an invitation that a test declines is gone the next time the list is read.
 */
export function serveMine(mock: MockAdapter, memberships: OrganizationMembershipWire[]) {
  mock
    .onGet(MINE)
    .reply(() => [200, listOf(memberships.filter(({ status }) => ON_MY_LIST.includes(status)))]);
  return memberships;
}

/**
 * Signs `ME` in, with whatever else a screen reads of the account.
 *
 * `status` too: the first request made while it is unknown restores the session from the phone's
 * storage, finds none here, and signs `ME` out again.
 */
export function signIn(account: Partial<User> = {}) {
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: ME, ...account } as never,
  });
}

/** What the last screen read. */
let client: QueryClient | undefined;

/** Nobody signed in, nothing kept and the app online, for whichever test is next. */
export function resetSession() {
  useAuthStore.setState({ status: 'unauthenticated', isAuthenticated: false, user: null, access: null });
  useConnectivityStore.setState({ isOnline: true, source: 'assumed', lastSuccessAt: null });
  // A hook may ask to keep its answer for half an hour, and Jest would wait as long.
  client?.clear();
}

/**
 * The app's own defaults, without the waiting: no retries, and nothing kept once the screen is
 * gone, or Jest waits five minutes for a finished mutation to expire.
 */
export function newClient() {
  client = new QueryClient({
    defaultOptions: {
      queries: { ...queryDefaults.queries, retry: false, retryDelay: 0, gcTime: 0 },
      mutations: { ...queryDefaults.mutations, gcTime: 0 },
    },
  });
  return client;
}

/** What every screen stands in, with nothing left out but the network. */
export function Surroundings({ queries, children }: { queries: QueryClient; children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queries}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>{children}</NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

export function renderScreen(element: React.ReactElement) {
  return render(<Surroundings queries={newClient()}>{element}</Surroundings>);
}
