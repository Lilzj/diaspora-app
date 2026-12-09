import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';
import type { AuthorExpertise as AuthorExpertiseType } from '@/types/social';
import { Avatar } from './Avatar';
import { ReputationBadge } from './ReputationBadge';
import { FollowButton } from './FollowButton';
import { Icon } from './Icon';
import { useLiveFollowerCount } from '@/hooks/community-social';
import { fixedColours } from '@/design-system/tokens';

interface ContributorRowProps {
  contributor: AuthorExpertiseType;
  rank?: number;
}

export function ContributorRow({ contributor, rank }: ContributorRowProps) {
  const handlePress = () => router.push(`/contributor/${contributor.userId}`);
  const primaryCountry = contributor.countryVerifications.find((v) => v.isVerified);

  // Moves when this member follows from the row (Android UAT, 3 Nov 2026).
  const followers = useLiveFollowerCount(contributor.userId, contributor.followerCount);

  const onPodium = rank !== undefined && rank >= 1 && rank <= 3;

  return (
    <TouchableOpacity
      onPress={handlePress}
      activeOpacity={0.8}
      className="flex-row items-center bg-surface-card rounded-xl p-4 mb-2"
      style={{ shadowColor: fixedColours.black, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 2, elevation: 1 }}
    >
      {/* A medal and the rank: one colour of medal cannot say which of the three it is. */}
      {onPodium ? (
        <View className="flex-row items-center gap-0.5 mr-3">
          <Icon name="medal" size="sm" tone="secondary" />
          <Text className="text-sm font-bold text-content-secondary">{rank}</Text>
        </View>
      ) : null}
      <Avatar uri={contributor.avatarUrl} name={contributor.name} size={44} />
      <View className="flex-1 ml-3">
        <Text className="text-sm font-semibold text-content-primary">{contributor.name}</Text>
        <ReputationBadge level={contributor.reputationLevel} size="sm" />
        {primaryCountry && (
          <Text className="text-xs text-content-muted mt-0.5">
            {primaryCountry.flag} {primaryCountry.countryName} · {primaryCountry.yearsOfResidence} yrs
          </Text>
        )}
        <View className="flex-row items-center gap-1 mt-0.5">
          <Icon name="library-outline" size="xs" tone="faint" />
          <Text className="flex-shrink text-xs text-content-faint">
            {contributor.expertiseCategories.join(', ')}
          </Text>
        </View>
        <Text className="text-xs text-content-faint mt-0.5">
          {contributor.guidesPublished} guides · {followers} {followers === 1 ? 'follower' : 'followers'}
        </Text>
      </View>
      <FollowButton
        userId={contributor.userId}
        isFollowing={contributor.isFollowedByUser}
        size="sm"
      />
    </TouchableOpacity>
  );
}
