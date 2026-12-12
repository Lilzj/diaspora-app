import React from 'react';
import { View, Text, ActivityIndicator } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { FollowButton } from '@/components/FollowButton';
import { Icon } from '@/components/Icon';
import { Gutter } from '@/components/layout/gutter';
import { usePublicCreatorByUser } from '@/hooks/creator-economy';
import { PublicReputationPanel } from '@/components/creator/ReputationPanel';
import { useFollowState } from '@/hooks/community-social';
import { useAuthStore } from '@/store/auth';

/**
 * Who a contributor is, and following them.
 *
 * Added 20 Oct 2026, from `GET /creators/by-user/{userId}` and
 * `GET /community/follows/{userId}`. The page used to say "Diaspora does not
 * have contributor profiles", and had no Follow button, so nobody could follow
 * anybody. A member with no creator profile still has guides; the header then
 * says only that.
 *
 * Since 20 Oct 2026 a creator's public reputation follows
 * (`GET /creators/{creatorId}/reputation`): level, the public dimensions, the
 * counts, earned badges with their source, and what the server withholds, with
 * its reason.
 */
export function ContributorHeader({ userId }: { userId: string }) {
  const { creator, isLoading } = usePublicCreatorByUser(userId);
  const followState = useFollowState(userId);
  const viewerId = useAuthStore((state) => state.user?.userId ?? null);
  const isSelf = viewerId !== null && viewerId.toLowerCase() === userId.toLowerCase();

  if (isLoading) {
    return (
      <Gutter className="bg-surface-card py-6 border-b border-faint items-center">
        <ActivityIndicator />
      </Gutter>
    );
  }

  const name = creator?.displayName ?? 'This member';
  const followers = followState.data?.followerCount ?? creator?.followers ?? 0;

  return (
    <Gutter className="bg-surface-card py-5 border-b border-faint">
      <View className="flex-row items-center">
        {/* The member's photo; initials only when they have none (UAT, 3 Nov 2026). */}
        <View className="mr-4">
          <Avatar uri={creator?.avatarUrl} name={name} size={56} />
        </View>
        <View className="flex-1">
          <View className="flex-row items-center gap-1">
            <Text className="text-lg font-bold text-content-primary flex-shrink" numberOfLines={1}>
              {name}
            </Text>
            {creator?.isVerifiedCreator ? (
              <Icon name="checkmark-circle" size="sm" tone="primary" accessibilityLabel="Verified" />
            ) : null}
          </View>
          {creator ? (
            <Text className="text-xs text-content-muted mt-0.5">
              {followers} {followers === 1 ? 'follower' : 'followers'} · {creator.contentPublished} published
            </Text>
          ) : null}
        </View>
        {/* Seeded from the server's answer and remounted when it arrives. */}
        {!isSelf && followState.data ? (
          <FollowButton
            key={String(followState.data.isFollowing)}
            userId={userId}
            isFollowing={followState.data.isFollowing}
            size="md"
          />
        ) : null}
      </View>

      {creator?.bio ? (
        <Text className="text-sm text-content-secondary mt-3 leading-relaxed">{creator.bio}</Text>
      ) : null}

      {creator && creator.expertise.length > 0 ? (
        <View className="flex-row flex-wrap mt-3">
          {creator.expertise.slice(0, 6).map((item) => (
            <View key={item} className="bg-surface-muted rounded-full px-3 py-1 mr-2 mb-2">
              <Text className="text-[11px] font-semibold text-content-secondary">{item}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {!isSelf && followState.data ? (
        <Text className="text-[11px] text-content-faint mt-2">
          Follow to be told when {creator ? name.split(' ')[0] : 'they'} publish a new guide.
        </Text>
      ) : null}

      {creator ? (
        <View className="mt-4">
          <PublicReputationPanel creatorId={creator.creatorId} />
        </View>
      ) : null}
    </Gutter>
  );
}
