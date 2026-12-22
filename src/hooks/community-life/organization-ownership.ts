// Community Life hooks: handing an organisation over. ./index.ts is the overview of the whole module.
//
// An owner offers it to a member, who accepts or declines. Nothing changes until they accept.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as b12 from '@/lib/api/community-life-api';
import { communityLifeKeys } from '@/lib/api/community-life-api';
import type { FinancialError } from '@/lib/transport/financial-errors';
import { useAuthStore } from '@/store/auth';
import { LIVE_STALE_MS, decideNow, readOptions, readRolesAgain } from './shared';

/**
 * The last offer to hand an organisation over, for its owners and the member who was asked. Null
 * for everybody else.
 */
export function useOwnershipOffer(organizationId: string | undefined, isWanted = true) {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isAsked = isWanted && isAuthenticated && Boolean(organizationId);

  const query = useQuery({
    queryKey: communityLifeKeys.ownershipOffer(organizationId ?? ''),
    queryFn: () => b12.fetchOwnershipOffer(organizationId as string),
    enabled: isAsked,
    ...readOptions,
    staleTime: LIVE_STALE_MS,
  });

  return {
    offer: query.data ?? null,
    isLoading: isAsked && query.isPending,
    /** Only when nothing was read. An offer already on the screen stays there. */
    error: query.data === undefined ? ((query.error as FinancialError) ?? null) : null,
    refetch: query.refetch,
  };
}

/** What an owner can do about handing an organisation over. */
export type OwnershipOfferAct =
  | { act: 'offer'; membershipId: string; message: string }
  | { act: 'withdraw'; offerId: string };

/**
 * Offers the organisation to a member, or takes the offer back.
 *
 * Pending until the offer has been read again, so that the screen goes straight to what it is now.
 * Read again after a failure too: another owner may have asked somebody first.
 */
export function useChangeOwnershipOffer(organizationId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    ...decideNow,
    mutationFn: async (change: OwnershipOfferAct): Promise<void> => {
      const organization = organizationId as string;
      if (change.act === 'withdraw') {
        await b12.withdrawOwnershipOffer({ organizationId: organization, offerId: change.offerId });
      } else {
        const { membershipId, message } = change;
        await b12.offerOwnership({ organizationId: organization, membershipId, message });
      }
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: communityLifeKeys.ownershipOffer(organizationId ?? '') }),
  });
}

/** Accepts an organisation that the caller was asked to take over, or declines it. */
export function useAnswerOwnershipOffer(organizationId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    ...decideNow,
    mutationFn: (answer: { offerId: string; accept: boolean; reason?: string }) =>
      b12.answerOwnershipOffer({ organizationId: organizationId as string, ...answer }),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: communityLifeKeys.ownershipOffer(organizationId ?? '') });
      readRolesAgain(queryClient, organizationId);
    },
  });
}
