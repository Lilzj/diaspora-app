import React from 'react';
import { router } from 'expo-router';
import { Gutter } from '@/components/layout/gutter';
import { Notice } from '@/components/Notice';
import { useCommunityDeletionRequest, useMyCommunityOwnershipOffers } from '@/hooks/communities';
import { canPerform } from '@/lib/community/access';
import { dateWords } from '@/lib/domain/date-words';
import type { CommunityCapabilities, CommunityId } from '@/types/community-directory';

interface CommunityNoticesForYouProps {
  communityId: CommunityId;
  slug: string;
  capabilities: CommunityCapabilities | undefined;
}

/**
 * What waits on the reader alone, at the top of a community's page: their request to close it, and
 * an offer to take it over. Each is a notice with the way to its own screen, not a menu row.
 */
export function CommunityNoticesForYou({ communityId, slug, capabilities }: CommunityNoticesForYouProps) {
  // Only the owner is told, and only the owner is asked. Nobody else sees a
  // banner: a community told it might close closes early by itself, because
  // people leave. That is the whole reason for the thirty-day wait.
  const { request } = useCommunityDeletionRequest(slug, canPerform('request-deletion', capabilities));

  // The notice about an offer can be missed, and the offer runs out. Only somebody who helps to run a
  // community can be asked, so nothing is read for anybody else, or for its owner.
  const couldBeAsked =
    canPerform('view-moderation-queue', capabilities) && !canPerform('transfer-ownership', capabilities);
  const { offers } = useMyCommunityOwnershipOffers(couldBeAsked);
  const offer = couldBeAsked
    ? offers.find((item) => item.communityId === communityId && item.status === 'Offered')
    : undefined;

  return (
    <>
      {request && (request.status === 'AwaitingReview' || request.status === 'Approved') ? (
        <Gutter className="mb-3">
          <Notice
            tone={request.status === 'Approved' ? 'warning' : 'info'}
            icon="time-outline"
            title={
              request.status === 'Approved'
                ? 'This community is due to close'
                : 'Diaspora is reviewing your request to close this'
            }
            testID="community-closure-banner"
            actions={[{ label: 'Open the request', onPress: () => router.push(`/community/${slug}/close` as never) }]}
          >
            Only you can see this. Everything here carries on as normal until then.
          </Notice>
        </Gutter>
      ) : null}

      {offer ? (
        <Gutter className="mb-3">
          <Notice
            tone="info"
            icon="swap-horizontal-outline"
            title="You are asked to take this community over"
            testID="community-ownership-notice"
            actions={[{ label: 'See the offer', onPress: () => router.push(`/community/${slug}/ownership` as never) }]}
          >
            {`${offer.offeredByName?.trim() || 'The owner'} would like you to own it. You can answer until ${dateWords(new Date(offer.expiresAt))}.`}
          </Notice>
        </Gutter>
      ) : null}
    </>
  );
}
