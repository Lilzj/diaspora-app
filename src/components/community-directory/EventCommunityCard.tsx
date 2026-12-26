// ─────────────────────────────────────────────────────────────────────────────
// "Post in community", on the form that creates an event
//
// No route changes the community of an event, so the first save settles it, and a draft can be
// saved long before the last step. Since 25 Dec 2026 the form therefore asks on its first step as
// well, and says what was settled instead of offering a choice that would change nothing.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { Card } from '@/components/Card';
import { ChoiceCard } from '@/components/ChoiceCard';
import { postableCommunities } from '@/lib/community/event-posting';
import { CommunitiesNotLoaded, useAnsweredCommunityContext } from './AnsweredCommunityContext';

/** Where an event is posted. `saved` is the event as it was saved, null until it is. */
export function useEventCommunity(saved: { communityId?: string } | null, isRepeating: boolean) {
  const { availableCommunities, membershipSet, isMembershipWaiting, isMembershipFailed, retryMembership } =
    useAnsweredCommunityContext();
  // Only where the server says this member may post: the membership set's own `canPostToCommunity`.
  const postable = useMemo(
    () =>
      postableCommunities(membershipSet.memberships, (id) => availableCommunities.find((one) => one.id === id)),
    [membershipSet.memberships, availableCommunities]
  );
  const [chosenId, choose] = useState<string | null>(null);
  const communityId = saved ? saved.communityId : chosenId;

  return {
    /** The one it is posted in, or will be. A choice that is no longer offered (left the community) is none. */
    community: postable.find((one) => one.id === communityId) ?? null,
    choose,
    postable,
    saved,
    isRepeating,
    isWaiting: isMembershipWaiting,
    isFailed: isMembershipFailed,
    retry: retryMembership,
    /** Whether there is something to ask, or may be. */
    canAsk: postable.length > 0 || isMembershipWaiting || isMembershipFailed,
  };
}

type EventCommunity = ReturnType<typeof useEventCommunity>;

const START_AGAIN = 'remove this draft on its page and create the event again.';

/** What there is to say in place of the choice. Null when they can choose. */
function whyNoChoice({ community, postable, saved, isRepeating, isWaiting }: EventCommunity): string | null {
  if (isRepeating) {
    const notYet = 'A repeating event cannot be posted in a community yet.';
    return saved ? notYet : `${notYet} Make it a one-time event to choose one.`;
  }
  if (saved?.communityId) {
    return `Saved in ${community?.name ?? 'a community'}, and that cannot be changed any more. To post it somewhere else, ${START_AGAIN}`;
  }
  if (isWaiting) return 'Checking your communities…';
  if (postable.length === 0) {
    return 'You are not a current member of a community you can post in, so this event will be yours alone.';
  }
  return saved
    ? `Saved without a community, and that cannot be changed any more. To post it in one, ${START_AGAIN}`
    : null;
}

export function EventCommunityCard({ posting }: { posting: EventCommunity }) {
  const { community, choose, postable, saved, isRepeating, isFailed, retry } = posting;
  const why = whyNoChoice(posting);

  return (
    <Card>
      <Text className="text-sm font-bold text-content-primary">Post in community</Text>
      {isFailed && !isRepeating && !saved?.communityId ? (
        <CommunitiesNotLoaded onRetry={retry} />
      ) : why ? (
        <Text className="text-xs text-content-muted font-semibold mt-1">{why}</Text>
      ) : (
        <View className="mt-2">
          <Text className="text-xs text-content-muted font-semibold mb-2">
            Optional. It will be listed in that community’s events, hosted by you. You can choose one until the event is
            first saved.
          </Text>
          {[{ id: null, name: 'Don’t post in a community' }, ...postable].map(({ id, name }) => (
            <ChoiceCard
              key={id ?? 'none'}
              title={name}
              selected={(community?.id ?? null) === id}
              onPress={() => choose(id)}
              className="mb-2"
            />
          ))}
        </View>
      )}
    </Card>
  );
}
