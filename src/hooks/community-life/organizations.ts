// Community Life hooks: organizations. ./index.ts is the overview of the whole module.

import { useMemo, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as b18 from '@/lib/api/community-programme-api';
import { communityProgrammeKeys } from '@/lib/api/community-programme-api';
import * as b12 from '@/lib/api/community-life-api';
import { communityLifeKeys } from '@/lib/api/community-life-api';
import { isUnanswered } from '@/lib/community/capability-check';
import { shouldRetryQuery, type FinancialError } from '@/lib/transport/financial-errors';
import {
  checkCommunityAccess,
  combineOrganizationCapabilities,
  noOrganizationCapabilities,
} from '@/lib/domain/community-access';
import { AccessTier, type AccessRefusal } from '@/lib/domain/financial-access';
import { ORGANIZATION_FORMS, type OrganizationForm } from '@/lib/domain/organization-forms';
import { useAuthStore } from '@/store/auth';
import type {
  AnalyticsPeriod,
  OrganizationAnalytics,
  OrganizationCapabilities,
  OrganizationDashboard,
} from '@/types/community-advanced';
import { backed } from '@/types/community-advanced';
import type { OrganizationMembershipRole } from '@/types/community-life';
import {
  ANALYTICS_STALE_MS,
  DISCOVERY_STALE_MS,
  LIVE_STALE_MS,
  backendRead,
  decideNow,
  mutationOptions,
  readOptions,
  readRolesAgain,
} from './shared';
import { useCommunityAccess } from './hub';

/**
 * Registers an organisation, which makes somebody its owner.
 *
 * Until 24 Dec 2026 the screen made this request itself. What they may do was not read again, so a
 * form that had sent them there went on saying that they need an organisation.
 */
export function useCreateOrganization() {
  const queryClient = useQueryClient();

  return useMutation({
    // Now or not at all: with no connection the form says so, and keeps what was typed.
    ...decideNow,
    mutationFn: b12.createOrganization,
    onSuccess: ({ organizationId }) => readRolesAgain(queryClient, organizationId),
  });
}

/**
 * Sets how many places an event has. Organisers only.
 *
 * **Invalidates the event, because capacity changes what everyone else sees.**
 * Lowering a maximum below the current count makes an event full, which flips
 * `isFull` and turns every other viewer’s “Going” button into “Join the
 * waitlist”. Patching the cache locally would leave the organiser’s own screen
 * right and every list stale.
 */
/**
 * Announces the organisation.
 *
 * Invalidates the organisation itself and the directory lists: a published
 * organisation is a new arrival everywhere it was previously absent, which is
 * the whole point of publishing it. And the list of somebody's own, which says
 * whether each can have events.
 */
export function usePublishOrganization() {
  const queryClient = useQueryClient();

  return useMutation({
    ...mutationOptions,
    mutationFn: ({ organizationId, visibility }: { organizationId: string; visibility: 'Public' | 'Private' }) =>
      b12.publishOrganization(organizationId, visibility),
    onSuccess: (organization) => {
      void queryClient.invalidateQueries({
        queryKey: communityLifeKeys.organization(organization.organizationId),
      });
      void queryClient.invalidateQueries({ queryKey: communityLifeKeys.organizationsAll() });
      void queryClient.invalidateQueries({ queryKey: communityProgrammeKeys.myOrganizations() });
    },
  });
}

// ═════════════════════════════════════════════════════════════════════════════
// OrganizationCommunityRepository — GAP-013/014
// ═════════════════════════════════════════════════════════════════════════════

/** The read itself, for a hook here that has to know what came of it. */
function useMyOrganizationsRead() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  return useQuery({
    queryKey: communityProgrammeKeys.myOrganizations(),
    queryFn: b18.fetchMyOrganizations,
    enabled: isAuthenticated,
    ...readOptions,
  });
}

/** Every organisation somebody belongs to, whatever their role there. */
export function useMyOrganizations() {
  return backendRead(useMyOrganizationsRead(), []);
}

/**
 * What the caller may do in this organization.
 *
 * Fetched, then intersected with the platform ladder — a Restricted account
 * loses write capabilities even where the organization granted them. The
 * intersection can only ever *remove*, which is what keeps §19 true: there is
 * no path through this hook that grants a capability the server did not.
 *
 * Before the server answers, the value is `noOrganizationCapabilities` — every
 * flag false — so a dashboard renders nothing management-related during the
 * first paint rather than flashing controls and withdrawing them.
 */
export function useOrganizationCapabilities(organizationId: string | undefined): {
  capabilities: OrganizationCapabilities;
  isLoading: boolean;
  /** The read failed and settled nothing. Every flag is false then, and none of them is a no. */
  isUnanswered: boolean;
  isSimulated: boolean;
  isEnabled: boolean;
  refetch: () => void;
} {
  const access = useCommunityAccess();

  const query = useQuery({
    queryKey: communityProgrammeKeys.capabilities(organizationId ?? ''),
    queryFn: () => b18.fetchOrganizationCapabilities(organizationId as string),
    enabled: Boolean(organizationId),
    ...readOptions,
  });

  const capabilities = useMemo(() => {
    const granted = query.data ?? noOrganizationCapabilities(organizationId ?? '');
    return combineOrganizationCapabilities(granted, access);
  }, [query.data, organizationId, access]);

  return {
    capabilities,
    isLoading: query.isLoading,
    isUnanswered: isUnanswered(query),
    isSimulated: false,
    isEnabled: true,
    refetch: () => void query.refetch(),
  };
}

/** Whether there is an organisation somebody may make a thing for, and if there is none, why. */
export type OrganizationStanding =
  /** The server gives an account like theirs no list. `refusal` says what is wrong. */
  | 'refused'
  /** Their organisations have not been read yet. */
  | 'checking'
  /** They could not be read. That is not a no. */
  | 'unchecked'
  /** They belong to none. */
  | 'none'
  /** They belong to one or more, and their role includes it in none of them. */
  | 'notIncluded'
  /** Their role includes it, and the organisation itself cannot have one now. `stopped` has them. */
  | 'stopped'
  /** There is at least one, once their account is verified. `refusal` says what that takes. */
  | 'unverified'
  /** There is at least one. */
  | 'offered';

/**
 * The organisations somebody may make a thing for: a poll, an opportunity, a campaign or an event.
 *
 * The server lists every organisation they belong to, with what their role includes in each. The
 * forms offered them all, and the server refused the rest once a form was filled in (23 Dec 2026).
 *
 * The flag decides, and never the name of the role. It goes through the same intersection as
 * `useOrganizationCapabilities`, so a restricted account is offered no more here than there.
 *
 * Their account comes before any of that. The server wants a verified one of whoever makes any of
 * the four, and not of whoever joins an organisation or is given a role in it. `refusal` is for the
 * screen to give to its shell, which then says so in place of the form.
 */
export function useOrganizationsToCreateFor(form: OrganizationForm) {
  const access = useCommunityAccess();
  const accountState = useAuthStore((state) => state.user?.accountState);
  // Whoever starts the app with no connection can be signed in with no account read. That is not an
  // account that is not verified: their organisations decide then, and the server after them.
  const isAccountUnread = access.isAuthenticated && !accountState;
  const refusal: AccessRefusal = isAccountUnread
    ? { allowed: true }
    : checkCommunityAccess(ORGANIZATION_FORMS[form].account, accountState, access.isAuthenticated);
  const read = useMyOrganizationsRead();
  const included = (read.data ?? []).filter(
    ({ capabilities }) => combineOrganizationCapabilities(capabilities, access)[form]
  );
  // The server asks this of an event, and of none of the other three.
  const isStopped = ({ eventsBlockedBy }: b18.MyProgrammeOrganization) =>
    form === 'canManageEvents' && eventsBlockedBy !== null;
  const ready = included.filter((organization) => !isStopped(organization));

  let standing: OrganizationStanding;
  // Before the list, which is refused to a restricted account and to one that is not set up yet.
  // Read as an answer that did not come, that would be put down to the connection.
  if (!refusal.allowed && (access.isRestricted || access.tier < AccessTier.Limited)) standing = 'refused';
  // One that was read stays on offer when a later read fails.
  else if (ready.length > 0) standing = refusal.allowed ? 'offered' : 'unverified';
  // Nothing is known while it is asked again after a failure, either.
  else if (read.isError || (read.isPending && read.isFetched)) standing = 'unchecked';
  else if (read.isPending) standing = 'checking';
  else if (included.length > 0) standing = 'stopped';
  else standing = read.data.length === 0 ? 'none' : 'notIncluded';

  return {
    /** Whether their account lets them make it at all, and if it does not, why and what to do. */
    refusal,
    /** The ones to offer: none while their account is refused. */
    organizations: refusal.allowed ? ready : [],
    /** The ones their role would let them make it for, that cannot have one now. For saying why. */
    stopped: included.filter(isStopped),
    standing,
    /** Nothing is known, and an answer is on its way. */
    isChecking: standing === 'checking' || (standing === 'unchecked' && read.isFetching),
    checkAgain: () => void read.refetch(),
  };
}

/**
 * Which of them a form is for.
 *
 * `organizationId` is empty while it is for whoever fills the form in, and `null` while nobody is
 * chosen. What was chosen is never exchanged for another. One they may not make it for, one whose
 * role was taken from them meanwhile, and one nobody could check yet are not sent, and the form is
 * not sent as somebody else's either: it asks again.
 */
export function useOrganizationChoice(
  form: OrganizationForm,
  {
    orThemself = false,
    asked,
  }: {
    /** It can be for whoever fills the form in, and is until they choose an organisation. */
    orThemself?: boolean;
    /** The organisation the form was opened for. */
    asked?: string;
  } = {}
) {
  const offer = useOrganizationsToCreateFor(form);
  const [chosen, choose] = useState<string | null>(asked || (orThemself ? '' : null));

  // A form that is only for organisations begins with the first. That is then the one chosen, so it
  // stays when the list is read again and another comes first.
  const first = offer.organizations[0]?.organizationId;
  if (chosen === null && first) choose(first);

  const stands =
    chosen === '' ? orThemself : offer.organizations.some(({ organizationId }) => organizationId === chosen);

  return { ...offer, form, orThemself, organizationId: stands ? chosen : null, choose };
}

export type OrganizationChoice = ReturnType<typeof useOrganizationChoice>;

/**
 * The organization dashboard's first paint.
 *
 * B18 answers capabilities and six section counts in one call, computed live —
 * `computedAt` is the moment the request was served, so there is no projection
 * to be stale against.
 *
 * **The other four counts are `null`, not zero.** `DashboardCountsResponse`
 * counts nothing about events, series or campaigns, because those aggregates
 * are B12's and B15's and the dashboard route deliberately does not reach
 * across for them. Filling them with zeroes here would turn "not counted" into
 * "none", which is the class of quiet lie this remediation exists to remove.
 *
 * The overview tiles are built from the six real counts and marked `backed`,
 * because they are the server's own figures.
 */
export function useOrganizationDashboard(organizationId: string | undefined) {
  const { capabilities } = useOrganizationCapabilities(organizationId);

  const query = useQuery({
    queryKey: communityProgrammeKeys.dashboard(organizationId ?? ''),
    queryFn: () => b18.fetchOrganizationDashboard(organizationId as string),
    enabled: Boolean(organizationId),
    ...readOptions,
    staleTime: LIVE_STALE_MS,
  });

  const dashboard = useMemo<OrganizationDashboard | null>(() => {
    const served = query.data;
    if (!served) return null;

    return {
      organizationId: served.organizationId,
      organizationName: served.organizationName,
      // B18 answers a B5 media identifier rather than a URL; the adapter does
      // not invent one, and the screen renders its placeholder.
      organizationLogo: null,
      // The capability set already went through the platform-ladder
      // intersection in `useOrganizationCapabilities`, which can only remove.
      capabilities,
      metrics: [
        {
          key: 'activeMembers',
          label: 'Active members',
          value: backed(served.counts.activeMembers),
          icon: 'people-outline',
        },
        {
          key: 'pendingMemberApplications',
          label: 'Applications waiting',
          value: backed(served.counts.pendingMemberApplications),
          icon: 'hourglass-outline',
        },
        {
          key: 'openOpportunities',
          label: 'Open opportunities',
          value: backed(served.counts.openOpportunities),
          icon: 'hand-left-outline',
        },
        {
          key: 'openPolls',
          label: 'Open polls',
          value: backed(served.counts.openPolls),
          icon: 'bar-chart-outline',
        },
      ],
      counts: {
        pendingMemberApplications: served.counts.pendingMemberApplications,
        activeMembers: served.counts.activeMembers,
        upcomingEvents: null,
        activeSeries: null,
        activeCampaigns: null,
        draftCampaigns: null,
        openOpportunities: served.counts.openOpportunities,
        pendingVolunteerApplications: served.counts.pendingVolunteerApplications,
        openPolls: served.counts.openPolls,
        unreadAnnouncements: served.counts.recentAnnouncements,
      },
      analyticsSource: 'backend',
    };
  }, [query.data, capabilities]);

  return {
    dashboard,
    isLoading: query.isLoading,
    isError: query.isError,
    error: (query.error as FinancialError) ?? null,
    refetch: query.refetch,
    isSimulated: false,
    isEnabled: true,
  };
}

/**
 * An organization's programme analytics.
 *
 * Computed on read, from the rows themselves — `computedAt` is the moment the
 * request was served, so there is no nightly rollup to be a day stale against.
 *
 * **Three series, and two nulls.** B18 computes member growth, volunteer hours
 * and poll participation. Attendance belongs to B12 and giving to B15, and this
 * route computes neither — so those two are `null` and the charts are omitted,
 * rather than drawn as a flat line at zero that would read as "nobody came" and
 * "nobody gave".
 */
export function useOrganizationAnalytics(
  organizationId: string | undefined,
  period: AnalyticsPeriod
) {
  const query = useQuery({
    queryKey: communityProgrammeKeys.analytics(organizationId ?? '', period),
    queryFn: () => b18.fetchOrganizationAnalytics(organizationId as string, period),
    enabled: Boolean(organizationId),
    ...readOptions,
    staleTime: ANALYTICS_STALE_MS,
  });

  const analytics = useMemo<OrganizationAnalytics | null>(() => {
    const served = query.data;
    if (!served) return null;
    return {
      organizationId: served.organizationId,
      period,
      source: 'backend',
      memberGrowth: served.memberGrowth,
      eventAttendance: null,
      donationTotals: null,
      volunteerHours: served.volunteerHours,
      pollParticipation: served.pollParticipation,
      computedAt: served.computedAt,
    };
  }, [query.data, period]);

  return {
    analytics,
    isLoading: query.isLoading,
    isError: query.isError,
    error: (query.error as FinancialError) ?? null,
    refetch: query.refetch,
    isSimulated: false,
    isEnabled: true,
  };
}

export function useAssignOrganizationRole(organizationId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    ...mutationOptions,
    // `OrganizationMembershipRole` rather than `string`: B12 refuses an unknown role
    // name and there is no reason for the screen to be able to compose one.
    mutationFn: ({ userId, role }: { userId: string; role: OrganizationMembershipRole }) =>
      b18.assignOrganizationRole(organizationId as string, userId, role),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: communityProgrammeKeys.membershipAll() });
      if (organizationId) {
        void queryClient.invalidateQueries({ queryKey: communityProgrammeKeys.capabilities(organizationId) });
      }
    },
  });
}

export function useAnnouncements(params: { scope?: string; scopeId?: string } = {}) {
  const query = useInfiniteQuery({
    queryKey: communityProgrammeKeys.announcements(params.scope ?? 'all', params.scopeId),
    queryFn: ({ pageParam }) =>
      b18.fetchAnnouncements({ ...params, cursor: pageParam as string | undefined }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.nextCursor ?? undefined : undefined),
    retry: shouldRetryQuery,
    staleTime: DISCOVERY_STALE_MS,
  });

  return {
    announcements: query.data?.pages.flatMap((page) => page.items) ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    error: (query.error as FinancialError) ?? null,
    fetchNextPage: query.fetchNextPage,
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    refetch: query.refetch,
    isSimulated: false,
    isEnabled: true,
  };
}

export function usePublishAnnouncement() {
  const queryClient = useQueryClient();

  return useMutation({
    ...mutationOptions,
    mutationFn: (request: Parameters<typeof b18.publishAnnouncement>[0]) =>
      b18.publishAnnouncement(request),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: communityProgrammeKeys.announcementsAll() });
      void queryClient.invalidateQueries({ queryKey: communityProgrammeKeys.hubAnnouncements() });
    },
  });
}
