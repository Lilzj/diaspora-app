// Communities hooks: directory. ./index.ts is the overview of the whole module.

import { useCallback, useMemo } from 'react';
import { queryOptions, useInfiniteQuery, useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query';
import type {
  Community,
  CommunityCapabilities,
  CommunityComparison,
  CommunityDirectoryEntry,
  CommunityDirectoryPage,
  CommunityDirectoryQuery,
  CommunityId,
  CommunityRef,
  CommunityStatistics,
  StatisticsPeriod,
} from '@/types/community-directory';
import {
  MULTI_COMMUNITY_GAPS,
  areMultiCommunityGapsEnabled,
  getCommunityFeatureFlags,
} from '@/config/multi-community-gaps';
import { communityDirectoryGapKeys } from '@/lib/api/community-gap-directory-api';
import {
  fetchCapabilities,
  fetchCommunity,
  fetchCommunityComparison,
  fetchCommunityDirectory,
  fetchCommunityStatistics,
  fetchCommunitySuggestionsReal,
} from '@/lib/api/community-entity-api';
import { communityScopedKeys } from '@/lib/api/community-directory-api';
import {
  canonicalCommunityIds,
  resolveInterestedCommunityIds,
  resolveMyCommunityIds,
  resolvePrimaryMembership,
  toRef,
} from '@/lib/community/scope';
import { communityUnavailableReason } from '@/lib/community/access';
import { mergeCommunityMetadata, readCommunityMetadata } from '@/lib/community/persistence';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { FinancialError } from '@/lib/transport/financial-errors';
import { useAuthStore } from '@/store/auth';
import { useCommunityContextStore } from '@/store/community-context';
import { useMembershipSet } from './membership';
import { realMeta } from './shared';
import type { CommunityQueryMeta } from './shared';

/**
 * The directory page the lookup reads: the most the route serves at once
 * (`CommunityProgrammeLimits.MaxPageSize`). It was 250, which the route cut to
 * 50 without saying so. A community the lookup must name that this page does
 * not hold, it reads by id; see `useAvailableCommunities`.
 */
const LOOKUP_LIMIT = 50;

export function useCommunityDirectory(
  query: CommunityDirectoryQuery = {}
): UseQueryResult<CommunityDirectoryPage> & CommunityQueryMeta {
  const flags = getCommunityFeatureFlags();

  // The product switch only. The route is real; see `realMeta`.
  const enabled = flags.multiCommunityEnabled;

  const result = useQuery({
    queryKey: communityDirectoryGapKeys.directory(query),
    queryFn: async ({ signal }) => {
      const page = await fetchCommunityDirectory(query, signal);
      // Warm the offline metadata cache as a side effect of normal use, so a
      // switcher can render names and flags without a network (§45).
      void mergeCommunityMetadata(page.items.map((entry) => entry.community));
      return page;
    },
    enabled,
    // Community metadata is slow-moving. §60 forbids repeated metadata requests.
    staleTime: 5 * 60_000,
    gcTime: 30 * 60_000,
    retry: 1,
  });

  return { ...result, ...realMeta(result) };
}

/**
 * The directory, page after page, for the directory screen.
 *
 * `useCommunityDirectory` reads one page, by design: the switcher searches
 * server-side and the lookup holds a bounded set. The directory screen is where
 * a member browses every community, and it read one page of 30 too, so the
 * 31st was never shown. This follows the route's cursor instead, one page each
 * time the member nears the end.
 *
 * A failed first page is a failed directory. A failed later page keeps the rows
 * already shown and is reported as `loadMoreFailed`, so the screen can offer a
 * retry without swapping the list for an error.
 */
export function useCommunityDirectoryPages(
  query: Omit<CommunityDirectoryQuery, 'cursor'> = {}
): CommunityQueryMeta & {
  entries: CommunityDirectoryEntry[];
  /** The first page's figure. The route declines to count, so it is usually null. */
  totalCount: number | null;
  isLoading: boolean;
  /** The first page failed, so there is nothing to show. */
  isError: boolean;
  hasMore: boolean;
  isFetchingMore: boolean;
  loadMoreFailed: boolean;
  /** The next page, unless there is none or one is already on its way. */
  loadMore: () => void;
  refetch: () => void;
} {
  const flags = getCommunityFeatureFlags();
  const enabled = flags.multiCommunityEnabled;

  const pages = useInfiniteQuery({
    queryKey: communityDirectoryGapKeys.directoryPages(query),
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) => {
      const page = await fetchCommunityDirectory({ ...query, cursor: pageParam ?? undefined }, signal);
      // The same warming as the single page: whatever the member browsed past can
      // still be named offline (§45).
      void mergeCommunityMetadata(page.items.map((entry) => entry.community));
      return page;
    },
    // On while the route says there is more and hands over the cursor to ask
    // with. Without a cursor there is nothing to ask for, whatever `hasMore` says.
    getNextPageParam: (lastPage) => (lastPage.hasMore ? (lastPage.nextCursor ?? undefined) : undefined),
    enabled,
    staleTime: 5 * 60_000,
    gcTime: 30 * 60_000,
    retry: 1,
  });

  const entries = useMemo(() => (pages.data?.pages ?? []).flatMap((page) => page.items), [pages.data]);
  const isError = pages.isError && !pages.data;

  return {
    ...realMeta({ isError }),
    entries,
    totalCount: pages.data?.pages[0]?.totalCount ?? null,
    isLoading: pages.isLoading,
    isError,
    hasMore: pages.hasNextPage,
    isFetchingMore: pages.isFetchingNextPage,
    loadMoreFailed: pages.isFetchNextPageError,
    // `cancelRefetch: false`: the end of a list can be reached twice before the
    // screen redraws, and by default a second call cancels the page on its way
    // and asks for it again. This reuses the request already running.
    loadMore: () => {
      if (pages.hasNextPage && !pages.isFetchingNextPage) {
        void pages.fetchNextPage({ cancelRefetch: false });
      }
    },
    refetch: () => void pages.refetch(),
  };
}

/**
 * One community, read by id for the lookup.
 *
 * A key of its own, and nothing saved to the device. `useCommunity` saves every
 * community it reads to the metadata cache, which is right for a page the member
 * opened. These reads follow the member's own relationships instead, and a saved
 * list of them would be the membership record `lib/community/persistence.ts`
 * keeps off the device (§41).
 */
function namedCommunityQuery(id: CommunityId, enabled: boolean) {
  return queryOptions({
    queryKey: communityDirectoryGapKeys.named(id),
    queryFn: ({ signal }) => fetchCommunity(id, signal),
    enabled,
    staleTime: 5 * 60_000,
    gcTime: 30 * 60_000,
    // A 404 is an answer, not a fault: the community is gone, or this member
    // cannot read it. Asking again would only ask again.
    retry: (failures, error) => failures < 1 && !isNotFound(error),
  });
}

function isNotFound(error: unknown): boolean {
  return error instanceof FinancialError && error.kind === 'notFound';
}

/** What the lookup keeps of one read by id. */
interface NamedRead {
  community: Community | null;
  /** The route says it is not there for this member, or it is archived. */
  gone: boolean;
}

/**
 * Module-level, so `useQueries` runs it only when a read changes, and shares its
 * structure from one render to the next.
 */
function summariseNamedReads(reads: UseQueryResult<Community>[]): NamedRead[] {
  return reads.map((read) => {
    const reason = read.data ? communityUnavailableReason(read.data) : null;
    return {
      community: read.data ?? null,
      gone:
        (read.isError && isNotFound(read.error)) ||
        reason === 'community-archived' ||
        reason === 'not-found',
    };
  });
}

/** For the callers that name nothing beyond what the lookup holds. */
const NO_IDS: readonly CommunityId[] = [];

/**
 * Every community the client can currently name.
 *
 * The lookup the projection needs, and the switcher's source. It has two halves.
 *
 *   One directory page, `LOOKUP_LIMIT` long and newest first: enough to name
 *   what a member browsing sees. §77 is why it holds no more: the switcher pages
 *   and searches the route for itself.
 *
 *   Every community the member's own lists and choices can show that the page
 *   does not hold, read by id: the ones they belong to, follow or are interested
 *   in, their primary, the one they are looking at, a cross-community selection,
 *   and the few they visited last (`RECENT_LIMIT`). That is bounded by the member
 *   rather than by the platform. It is also the only way to name a community no
 *   page lists: one still pending, as every new community starts, or a private
 *   or unlisted one.
 *
 * It used to be the page alone, on the reasoning that the communities in scope
 * are a handful and would be on it. Past the 50 newest they were not: an older
 * community had no name anywhere, so it was missing from "My communities", the
 * chip said "My primary community", and a chosen one was replaced at the next
 * reconcile. A community no page lists never had a name at all.
 *
 * `alsoName` adds ids for one caller, such as the community an event was posted
 * in; see `useNamedCommunity`.
 *
 * Falls back to the persisted metadata when the directory query cannot run —
 * offline, or before it has answered — so a community badge still renders a name
 * rather than an id; and to a saved record for a read by id that is still on its
 * way or failed for want of a connection. (This used to list "a release build"
 * first. That was true only because of a preview-flag gate left on a real route;
 * see `realMeta`.)
 */
export function useAvailableCommunities(alsoName: readonly CommunityId[] = NO_IDS): {
  /** Full records: the page's, and those read by id. */
  communities: Community[];
  refs: CommunityRef[];
  lookup: (id: CommunityId) => Community | CommunityRef | undefined;
  /**
   * What a member's choice may rest on: every community named here and every
   * one still being read by id, less any whose read found it gone or archived.
   */
  selectableIds: CommunityId[];
  isSimulated: boolean;
  isLoading: boolean;
  isOffline: boolean;
} {
  const enabled = getCommunityFeatureFlags().multiCommunityEnabled;
  const isOnline = useConnectivityStore((s) => s.isOnline);
  const directory = useCommunityDirectory({ limit: LOOKUP_LIMIT, includeJoined: true });
  const membershipSet = useMembershipSet().data;
  // Three reads of values the store already holds, rather than one selector
  // that builds an object: see `useCommunityContext` on why.
  const activeCommunityId = useCommunityContextStore((state) => state.activeCommunityId);
  const selectedCommunityIds = useCommunityContextStore((state) => state.selectedCommunityIds);
  const recentCommunityIds = useCommunityContextStore((state) => state.recentCommunityIds);

  const cached = useQuery({
    queryKey: communityScopedKeys.metadataCache(),
    queryFn: () => readCommunityMetadata(),
    staleTime: 60_000,
  });

  const page = useMemo(
    // `?.` guards the response, not the array inside it — see `lib/community/scope.ts`.
    () => (directory.data?.items ?? []).map((entry) => entry.community),
    [directory.data]
  );

  const wanted = useMemo(
    () =>
      canonicalCommunityIds([
        ...resolveMyCommunityIds(membershipSet),
        ...resolveInterestedCommunityIds(membershipSet),
        resolvePrimaryMembership(membershipSet)?.communityId,
        activeCommunityId,
        ...selectedCommunityIds,
        ...recentCommunityIds,
        ...alsoName,
      ]),
    [activeCommunityId, alsoName, membershipSet, recentCommunityIds, selectedCommunityIds]
  );

  const offPage = useMemo(() => {
    const onPage = new Set(page.map((community) => community.id));
    return wanted.filter((id) => !onPage.has(id));
  }, [page, wanted]);

  // Asked once the page has answered, so a community it holds is not read twice.
  const reads = useQueries({
    queries: offPage.map((id) => namedCommunityQuery(id, enabled && directory.isFetched)),
    combine: summariseNamedReads,
  });

  const communities = useMemo(() => {
    const held = new Map<CommunityId, Community>(page.map((community) => [community.id, community]));
    for (const read of reads) {
      if (read.community) held.set(read.community.id, read.community);
    }
    return [...held.values()];
  }, [page, reads]);

  const refs = useMemo<CommunityRef[]>(() => {
    const saved = cached.data ?? [];
    const named = new Map<CommunityId, CommunityRef>();

    // Offline or not yet answered: the persisted metadata is a `CommunityRef` superset.
    if (page.length === 0) {
      for (const entry of saved) named.set(entry.id, toRef(entry));
    }

    for (const community of communities) named.set(community.id, toRef(community));

    // A read by id still on its way, or failed for want of a connection: what
    // the device saved, if it saved one.
    const savedById = new Map(saved.map((entry) => [entry.id, entry]));
    for (const id of offPage) {
      const entry = savedById.get(id);
      if (entry && !named.has(id)) named.set(id, toRef(entry));
    }

    return [...named.values()];
  }, [cached.data, communities, offPage, page.length]);

  const byId = useMemo(() => {
    const map = new Map<CommunityId, Community | CommunityRef>();
    for (const ref of refs) map.set(ref.id, ref);
    // A full record beats a ref where both exist.
    for (const community of communities) map.set(community.id, community);
    return map;
  }, [communities, refs]);

  // A choice is let go of only on an answer: a read that found the community
  // gone or archived. Still reading is not an answer.
  const selectableIds = useMemo(() => {
    const gone = new Set(offPage.filter((_, index) => reads[index]?.gone));
    return canonicalCommunityIds([...refs.map((ref) => ref.id), ...wanted]).filter(
      (id) => !gone.has(id)
    );
  }, [offPage, reads, refs, wanted]);

  return {
    communities,
    refs,
    lookup: useCallback((id: CommunityId) => byId.get(id), [byId]),
    selectableIds,
    isSimulated: directory.isSimulated,
    isLoading: directory.isLoading,
    isOffline: !isOnline,
  };
}

/**
 * One community, named as the lookup names it, for a screen that shows a
 * community the member need not belong to, such as the one an event was posted
 * in. A community the lookup does not hold is read by id. One this member cannot
 * read answers 404, and stays unnamed.
 */
export function useNamedCommunity(
  id: CommunityId | null | undefined
): Community | CommunityRef | undefined {
  const alsoName = useMemo(() => (id ? [id] : NO_IDS), [id]);
  const { lookup } = useAvailableCommunities(alsoName);
  return id ? lookup(id) : undefined;
}

export function useCommunitySuggestions(
  presenceCountryCode?: string
): UseQueryResult<CommunityDirectoryEntry[]> & CommunityQueryMeta {
  const flags = getCommunityFeatureFlags();
  // Real since 21 Oct 2026 (`GET /recommendations/communities`), so not gated on
  // the simulation flag.
  const enabled = flags.communityOnboardingEnabled;

  const result = useQuery({
    queryKey: communityDirectoryGapKeys.suggestions(presenceCountryCode),
    queryFn: ({ signal }) => fetchCommunitySuggestionsReal(presenceCountryCode, signal),
    enabled,
    staleTime: 5 * 60_000,
    retry: 1,
  });

  return { ...result, ...realMeta(result) };
}

// ═════════════════════════════════════════════════════════════════════════════
// PROFILE — GAP-002, GAP-022
// ═════════════════════════════════════════════════════════════════════════════

export function useCommunity(
  idOrSlug: string | undefined
): UseQueryResult<Community> & CommunityQueryMeta {
  const enabled = Boolean(idOrSlug);

  const result = useQuery({
    queryKey: communityDirectoryGapKeys.community(idOrSlug ?? 'none'),
    queryFn: async ({ signal }) => {
      const community = await fetchCommunity(idOrSlug!, signal);
      void mergeCommunityMetadata([community]);
      return community;
    },
    enabled,
    // A suspended or archived community is cached briefly so a reinstatement
    // recovers without a restart (§75).
    staleTime: (query) => {
      const status = (query.state.data as Community | undefined)?.status;
      return status === 'Suspended' || status === 'Archived' ? 60_000 : 5 * 60_000;
    },
    retry: 1,
  });

  const meta = realMeta(result);
  const lifecycle = communityUnavailableReason(result.data);

  return {
    ...result,
    isSimulated: meta.isSimulated,
    unavailable: meta.unavailable ?? (result.data ? lifecycle : result.isLoading ? null : 'not-found'),
  };
}

export function useCommunityCapabilities(
  communityId: CommunityId | undefined
): UseQueryResult<CommunityCapabilities> & CommunityQueryMeta {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const enabled = Boolean(communityId) && isAuthenticated;

  const result = useQuery({
    queryKey: communityDirectoryGapKeys.capabilities(communityId ?? 'none'),
    queryFn: ({ signal }) => fetchCapabilities(communityId!, signal),
    enabled,
    // Deliberately short. A revoked capability must stop being effective quickly,
    // and until GAP-025 lands this staleTime *is* the exposure window.
    staleTime: 60_000,
    retry: 1,
  });

  return { ...result, ...realMeta(result) };
}

// ═════════════════════════════════════════════════════════════════════════════
// STATISTICS — GAP-007, GAP-008
// ═════════════════════════════════════════════════════════════════════════════

/**
 * A community's figures — real since 20 Oct 2026 (`GET /communities/{id}/statistics`).
 *
 * Gated on the product flag only, never on the gap switch: the route is real,
 * and the gap switch is false in every `production` build. Figures the server
 * cannot count arrive in `unavailableMetrics` and are rendered as such.
 */
export function useCommunityStatistics(
  communityId: CommunityId | undefined,
  period: StatisticsPeriod = '30d'
): UseQueryResult<CommunityStatistics> & CommunityQueryMeta {
  const flags = getCommunityFeatureFlags();
  const enabled = Boolean(communityId) && flags.communityStatisticsEnabled;

  const result = useQuery({
    queryKey: communityDirectoryGapKeys.statistics(communityId ?? 'none', period),
    queryFn: ({ signal }) => fetchCommunityStatistics(communityId!, period, signal),
    enabled,
    // A statistic that changes minute to minute is not a statistic.
    staleTime: 10 * 60_000,
    retry: 1,
  });

  return {
    ...result,
    isSimulated: false,
    unavailable: !flags.communityStatisticsEnabled
      ? 'feature-disabled'
      : result.isError
        ? 'statistics-unavailable'
        : null,
  };
}

export function useCommunityComparison(
  communityIds: readonly CommunityId[],
  period: StatisticsPeriod = '30d'
): UseQueryResult<CommunityComparison> & CommunityQueryMeta {
  const flags = getCommunityFeatureFlags();
  const ids = canonicalCommunityIds(communityIds);
  // The server compares two to four. Asking with five is a 400, not a comparison.
  const enabled = ids.length >= 2 && ids.length <= 4 && flags.communityComparisonEnabled;

  const result = useQuery({
    queryKey: communityDirectoryGapKeys.comparison(ids, period),
    queryFn: ({ signal }) => fetchCommunityComparison(ids, period, signal),
    enabled,
    staleTime: 10 * 60_000,
    retry: 1,
  });

  return {
    ...result,
    ...realMeta(result),
    unavailable: !flags.communityComparisonEnabled ? 'feature-disabled' : realMeta(result).unavailable,
  };
}

/** The gap register, for the register screen. Ordered by identifier. */
export function useMultiCommunityGaps() {
  return useMemo(
    () => ({
      gaps: Object.values(MULTI_COMMUNITY_GAPS).sort((a, b) => a.id.localeCompare(b.id)),
      isEnabled: areMultiCommunityGapsEnabled(),
      flags: getCommunityFeatureFlags(),
    }),
    []
  );
}
