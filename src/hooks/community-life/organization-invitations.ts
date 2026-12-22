// Community Life hooks: the private links that invite people into an organisation. ./index.ts is the
// overview of the whole module.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { communityLifeKeys, fetchOrganizationWire, refusalReason } from '@/lib/api/community-life-api';
import {
  cancelInvitationLink,
  fetchInvitationLinks,
  makeInvitationLink,
  openInvitationLink,
  withdrawInvitation,
} from '@/lib/api/organization-invitations';
import type { FinancialError } from '@/lib/transport/financial-errors';
import { useKeptInvitation, type KeptInvitation } from '@/store/kept-invitation';
import type { OrganizationWire } from '@/types/community-life';
import { useMyOrganizationMembership } from './organization-roster';
import { LIVE_STALE_MS, mutationOptions, readOptions } from './shared';

/** Sent now or not at all. The default holds a write made with no connection, and sends it later. */
const sendNow = { ...mutationOptions, networkMode: 'always' } as const;

/** The links nobody has opened yet, newest first. For the organisation's administrators. */
export function useInvitationLinks(organizationId: string) {
  const query = useQuery({
    queryKey: communityLifeKeys.invitationLinks(organizationId),
    queryFn: () => fetchInvitationLinks(organizationId),
    enabled: Boolean(organizationId),
    ...readOptions,
    staleTime: LIVE_STALE_MS,
  });

  return {
    links: query.data ?? [],
    isRead: query.data !== undefined,
    isLoading: query.isPending,
    error: (query.error as FinancialError) ?? null,
    refetch: query.refetch,
  };
}

/** What to call the organisation in the message a link is sent with. Null until it is known. */
export function useOrganizationName(organizationId: string): string | null {
  const query = useQuery({
    queryKey: communityLifeKeys.organization(organizationId),
    queryFn: () => fetchOrganizationWire(organizationId),
    enabled: Boolean(organizationId),
    ...readOptions,
  });
  return query.data?.name ?? null;
}

export function useMakeInvitationLink(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    ...sendNow,
    mutationFn: (label: string) => makeInvitationLink({ organizationId, label }),
    // After a failure too: with no answer, a link may have been made that nobody was shown.
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: communityLifeKeys.organizationMemberships(organizationId) }),
  });
}

/**
 * Takes back a link nobody has opened, or the invitation of somebody who opened one and has not
 * answered.
 *
 * Pending until the lists have been read again, after a refusal as well: the usual one is that the
 * link was opened, or the invitation answered, a moment before.
 */
export function useTakeBackInvitation(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    ...sendNow,
    mutationFn: ({ kind, id }: { kind: 'link' | 'person'; id: string }): Promise<unknown> =>
      kind === 'link'
        ? cancelInvitationLink({ organizationId, linkId: id })
        : withdrawInvitation({ organizationId, membershipId: id }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: communityLifeKeys.organizationMemberships(organizationId) }),
  });
}

/**
 * Whether the reader has an invitation to this organisation to answer. It is asked separately, because
 * an organisation's own read names nobody's membership but an active one.
 */
export function useIsInvited(org: OrganizationWire | null): boolean {
  const isListedMember = org?.viewerMembershipStatus === 'Active';
  const own = useMyOrganizationMembership(org?.organizationId, !isListedMember);
  return !isListedMember && own.membership?.status === 'Invited';
}

/**
 * Opens an invitation that came by link. What the server answers becomes the caller's membership.
 *
 * Any answer ends the kept invitation, a refusal included, and also when they have left the screen
 * by then. Only when there was none is it still kept, to be opened again.
 */
export function useOpenInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    ...sendNow,
    mutationFn: (invitation: KeptInvitation) => openInvitationLink(invitation.code),
    onSuccess: (membership, invitation) => {
      queryClient.setQueryData(communityLifeKeys.myOrganizationMembership(membership.organizationId), membership);
      useKeptInvitation.getState().forget(invitation);
    },
    onError: (cause, invitation) => {
      if (refusalReason(cause)) useKeptInvitation.getState().forget(invitation);
    },
  });
}
