// Community Life hooks: who belongs to an organisation. ./index.ts is the overview of the whole
// module.
//
// Not ./memberships.ts, which is the paid programme an organisation may also run. The server keeps
// the two apart (`/community-life/organizations/{id}/members` here, `/communities/{id}/memberships`
// there), and being in one says nothing about the other.

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as b12 from '@/lib/api/community-life-api';
import { communityLifeKeys } from '@/lib/api/community-life-api';
import { communityProgrammeKeys } from '@/lib/api/community-programme-api';
import type { FinancialError } from '@/lib/transport/financial-errors';
import { useAuthStore } from '@/store/auth';
import type {
  OrganizationMembershipRole,
  OrganizationMembershipStatus,
  OrganizationMembershipWire,
} from '@/types/community-life';
import { LIVE_STALE_MS, mutationOptions, readOptions } from './shared';

/**
 * A decision about a person is made now or not at all.
 *
 * The default holds a write made with no connection and sends it when there is one. By then
 * somebody else may have answered, and whoever pressed the button has moved on.
 */
const decideNow = { ...mutationOptions, networkMode: 'always' } as const;

/**
 * The caller's own membership of an organisation, a request or an invitation included. Null when
 * there is none. Nobody signed in has one, so none is asked for.
 */
export function useMyOrganizationMembership(organizationId: string | undefined, isWanted = true) {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isAsked = isWanted && isAuthenticated && Boolean(organizationId);

  const query = useQuery({
    queryKey: communityLifeKeys.myOrganizationMembership(organizationId ?? ''),
    queryFn: () => b12.fetchMyOrganizationMembership(organizationId as string),
    enabled: isAsked,
    ...readOptions,
    staleTime: LIVE_STALE_MS,
  });

  return {
    membership: query.data ?? null,
    isLoading: query.isLoading,
    /** Asked and not answered. Taking this for "none" would offer Join to somebody already invited. */
    isUnanswered: isAsked && !query.isLoading && query.data === undefined,
    refetch: query.refetch,
  };
}

/** What somebody can do about their own membership. */
export type OwnMembershipAct =
  | { act: 'join' | 'leave' }
  | { act: 'accept' | 'decline'; membershipId: string };

/** Joins, leaves, or answers an invitation. The server's answer becomes the caller's membership. */
export function useChangeMyOrganizationMembership(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    ...decideNow,
    mutationFn: async (change: OwnMembershipAct): Promise<OrganizationMembershipWire | null> => {
      switch (change.act) {
        case 'join':
          return b12.joinOrganization(organizationId);
        case 'leave':
          await b12.leaveOrganization(organizationId);
          return null;
        default:
          return b12.decideOrganizationMembership({
            organizationId,
            membershipId: change.membershipId,
            approve: change.act === 'accept',
          });
      }
    },
    onSuccess: (membership) => {
      queryClient.setQueryData(communityLifeKeys.myOrganizationMembership(organizationId), membership);
    },
  });
}

/** An organisation's people in one status, a page at a time. For its administrators. */
export function useOrganizationRoster(
  organizationId: string | undefined,
  filter: { status: OrganizationMembershipStatus; minimumRole?: OrganizationMembershipRole },
  isWanted = true
) {
  const isAsked = isWanted && Boolean(organizationId);

  const query = useInfiniteQuery({
    queryKey: communityLifeKeys.organizationMembershipList(
      organizationId ?? '',
      filter.status,
      filter.minimumRole
    ),
    queryFn: ({ pageParam }) =>
      b12.fetchOrganizationMemberships({
        organizationId: organizationId as string,
        ...filter,
        cursor: pageParam as string | undefined,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? (last.nextCursor ?? undefined) : undefined),
    enabled: isAsked,
    ...readOptions,
    staleTime: LIVE_STALE_MS,
  });

  return {
    memberships: query.data?.pages.flatMap((page) => page.items) ?? [],
    /** Whether the list was read. An empty one that was not says nothing about who is waiting. */
    isRead: query.data !== undefined,
    /** Until it is read or refused, a read that has not started included. */
    isLoading: isAsked && query.isPending,
    error: (query.error as FinancialError) ?? null,
    hasNextPage: query.hasNextPage,
    fetchNextPage: query.fetchNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    refetch: query.refetch,
  };
}

/**
 * Approves or refuses somebody who asked to join.
 *
 * Pending until the list has been read again, so a request just answered cannot be pressed twice.
 * Read again after a failure too: the usual one is that another administrator answered first.
 */
export function useDecideJoinRequest(organizationId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    ...decideNow,
    mutationFn: (decision: { membershipId: string; approve: boolean; reason?: string; shareReason?: boolean }) =>
      b12.decideOrganizationMembership({ organizationId: organizationId as string, ...decision }),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: communityLifeKeys.organizationMemberships(organizationId ?? ''),
      }),
  });
}

/**
 * Removes a member, or brings back somebody who was removed.
 *
 * Pending until the lists have been read again, for the reason above: the person moves from one to
 * the other.
 */
export function useRemoveOrRestoreMember(organizationId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    ...decideNow,
    mutationFn: ({ act, membershipId }: { act: 'remove' | 'restore'; membershipId: string }) => {
      const change = act === 'remove' ? b12.removeOrganizationMember : b12.restoreOrganizationMember;
      return change({ organizationId: organizationId as string, membershipId });
    },
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: communityLifeKeys.organizationMemberships(organizationId ?? ''),
      }),
  });
}

/**
 * Gives a member another role, the caller included.
 *
 * Done when the server has answered, without waiting for the lists: handing an organisation over is
 * two of these, and nothing should come between them.
 */
export function useChangeOrganizationMembershipRole(organizationId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    ...decideNow,
    mutationFn: (change: { membershipId: string; role: OrganizationMembershipRole }) =>
      b12.changeOrganizationMembershipRole({ organizationId: organizationId as string, ...change }),
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: communityLifeKeys.organizationMemberships(organizationId ?? ''),
      });
      // The programme's screens ask the server what the caller may do, and it answers from this role.
      void queryClient.invalidateQueries({
        queryKey: communityProgrammeKeys.capabilities(organizationId ?? ''),
      });
      void queryClient.invalidateQueries({ queryKey: communityProgrammeKeys.myOrganizations() });
    },
  });
}
