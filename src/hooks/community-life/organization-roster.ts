// Community Life hooks: who belongs to an organisation. ./index.ts is the overview of the whole
// module.
//
// Not ./memberships.ts, which is the paid programme an organisation may also run. The server keeps
// the two apart (`/community-life/organizations/{id}/members` here, `/communities/{id}/memberships`
// there), and being in one says nothing about the other.

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as b12 from '@/lib/api/community-life-api';
import { communityLifeKeys } from '@/lib/api/community-life-api';
import { CommunityCapabilities } from '@/lib/domain/community-access';
import type { FinancialError } from '@/lib/transport/financial-errors';
import { useAuthStore } from '@/store/auth';
import type {
  OrganizationMembershipRole,
  OrganizationMembershipStatus,
  OrganizationMembershipWire,
} from '@/types/community-life';
import { useAccountStanding } from './hub';
import { useOrganizationCapabilities } from './organizations';
import { LIVE_STALE_MS, decideNow, readOptions, readRolesAgain } from './shared';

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

/** What somebody can do about their own membership. `withdraw` takes back a request to join. */
export type OwnMembershipAct =
  | { act: 'join' | 'withdraw' | 'leave' }
  | { act: 'accept' | 'decline'; membershipId: string };

/**
 * Joins, takes back a request, leaves, or answers an invitation. The server's answer becomes the
 * caller's membership.
 *
 * Read again after a failure: the usual one is that an administrator was first, and then the button
 * that was pressed has nothing left to do.
 */
export function useChangeMyOrganizationMembership(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    ...decideNow,
    mutationFn: async (change: OwnMembershipAct): Promise<OrganizationMembershipWire | null> => {
      switch (change.act) {
        case 'join':
          return b12.joinOrganization(organizationId);
        case 'withdraw':
          await b12.withdrawMembershipRequest(organizationId);
          return null;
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
    onError: () => {
      void queryClient.invalidateQueries({
        queryKey: communityLifeKeys.myOrganizationMembership(organizationId),
      });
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

/** Whether somebody may give an organisation's members another role, remove them, or bring them back. */
export type MemberManagementStanding =
  /** Not with an account like theirs. `refusal` says what is wrong, and what to do. */
  | 'refused'
  /** What their role includes has not been read yet. */
  | 'checking'
  /** It could not be read. That is not a no. */
  | 'unchecked'
  /** Their role does not include it. */
  | 'notIncluded'
  | 'allowed';

/**
 * Whether the server would let the reader manage an organisation's members, to know before that is
 * offered.
 *
 * It asks for a verified account first, and for an administrator or an owner after that. Answering a
 * request to join is not part of this: that takes the role alone.
 */
export function useMemberManagement(organizationId: string | undefined) {
  const { refusal, isToldNothing } = useAccountStanding(CommunityCapabilities.ManageMembers);
  const { capabilities, isLoading, isUnanswered, isAskedAgain, refetch } =
    useOrganizationCapabilities(organizationId);

  let standing: MemberManagementStanding;
  if (isToldNothing) standing = 'refused';
  else if (isUnanswered || isAskedAgain) standing = 'unchecked';
  else if (isLoading) standing = 'checking';
  // Before the account: verifying it would not get them any further.
  else if (!capabilities.canManageMembers) standing = 'notIncluded';
  else standing = refusal.allowed ? 'allowed' : 'refused';

  return { standing, refusal, capabilities, isChecking: isLoading, checkAgain: refetch };
}

/**
 * Gives a member another role, the caller included.
 *
 * Never the owner's: a member is asked to take the organisation over (./organization-ownership.ts).
 */
export function useChangeOrganizationMembershipRole(organizationId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    ...decideNow,
    mutationFn: (change: { membershipId: string; role: OrganizationMembershipRole }) =>
      b12.changeOrganizationMembershipRole({ organizationId: organizationId as string, ...change }),
    onSettled: () => readRolesAgain(queryClient, organizationId),
  });
}
