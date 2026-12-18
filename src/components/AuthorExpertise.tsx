import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';
import type { ReputationLevel } from '@/types/reputation';
import type { GuideCategory, CountryRef } from '@/types/guide';
import type { CountryVerificationSummary } from '@/types/verification';
import { ReputationBadge } from './ReputationBadge';
import { FollowButton } from './FollowButton';
import { Avatar } from './Avatar';
import { CommunityTrustBadge } from './CommunityTrustBadge';
import { Icon } from './Icon';
import { useLiveFollowerCount } from '@/hooks/community-social';
import { Card } from '@/components/Card';
import { countNoun } from '@/lib/domain/value-words';

interface AuthorExpertiseProps {
  userId: string;
  name: string;
  /** The author's profile photo; initials when absent. */
  avatarUrl?: string | null;
  reputationLevel: ReputationLevel;
  countryVerifications: CountryVerificationSummary[];
  expertiseCategories: GuideCategory[];
  followerCount: number;
  isFollowedByUser: boolean;
  variant?: 'full' | 'compact' | 'inline';
}

export function AuthorExpertise({
  userId,
  name,
  avatarUrl,
  reputationLevel,
  countryVerifications,
  expertiseCategories,
  followerCount,
  isFollowedByUser,
  variant = 'compact',
}: AuthorExpertiseProps) {
  const primaryCountry = countryVerifications.find((v) => v.isVerified);
  // Moves when the reader follows from this card (Android UAT, 3 Nov 2026).
  const followers = useLiveFollowerCount(userId, followerCount);

  const handlePress = () => router.push(`/contributor/${userId}`);

  if (variant === 'inline') {
    return (
      <TouchableOpacity onPress={handlePress} className="flex-row items-center">
        <Avatar uri={avatarUrl} name={name} size={20} />
        <Text className="text-xs font-medium text-content-secondary ml-1.5">{name}</Text>
        <ReputationBadge level={reputationLevel} size="sm" showLabel={false} />
        {primaryCountry && (
          <Text className="text-xs text-content-muted ml-1">
            {primaryCountry.flag} {primaryCountry.yearsOfResidence}{countNoun(primaryCountry.yearsOfResidence, 'yr')}
          </Text>
        )}
      </TouchableOpacity>
    );
  }

  if (variant === 'compact') {
    return (
      <TouchableOpacity onPress={handlePress} className="flex-row items-center">
        <Avatar uri={avatarUrl} name={name} size={32} />
        <View className="ml-2.5 flex-1">
          <View className="flex-row items-center">
            <Text className="text-sm font-semibold text-content-primary">{name}</Text>
            <View className="ml-1.5">
              <ReputationBadge level={reputationLevel} size="sm" />
            </View>
          </View>
          <View className="flex-row items-center mt-0.5 flex-wrap">
            {primaryCountry && (
              <Text className="text-xs text-content-muted mr-2">
                {primaryCountry.flag} {primaryCountry.countryName} · {primaryCountry.yearsOfResidence} {countNoun(primaryCountry.yearsOfResidence, 'yr')}
              </Text>
            )}
            <CommunityTrustBadge
              profile={{
                reputationLevel,
                countryVerifications,
                guidesPublished: 1
              }}
              limit={1}
            />
          </View>
        </View>
      </TouchableOpacity>
    );
  }

  // Full variant
  return (
    <Card variant="inset" onPress={handlePress}>
      <View className="flex-row items-center">
        <Avatar uri={avatarUrl} name={name} size={48} />
        <View className="ml-3 flex-1">
          <Text className="text-base font-semibold text-content-primary">{name}</Text>
          <ReputationBadge level={reputationLevel} size="md" />
        </View>
        <FollowButton userId={userId} isFollowing={isFollowedByUser} size="sm" />
      </View>

      {/* Country & Community Trust Badges */}
      <View className="mt-3">
        <CommunityTrustBadge
          profile={{
            reputationLevel,
            countryVerifications,
            // No guide count or helpful votes: this card is given neither, and
            // both were derived from the follower count (Android UAT, 3 Nov 2026).
            yearsOnPlatform: primaryCountry ? primaryCountry.yearsOfResidence : undefined,
          }}
          size="md"
        />
      </View>

      {/* Expertise */}
      {expertiseCategories.length > 0 && (
        <View className="flex-row flex-wrap items-center mt-2">
          <Icon name="library-outline" size="xs" tone="muted" style={{ marginRight: 4 }} />
          <Text className="text-xs text-content-tertiary">
            {expertiseCategories.join(', ')}
          </Text>
        </View>
      )}

      {/* Followers */}
      <View className="flex-row items-center gap-1 mt-2">
        <Icon name="people-outline" size="xs" tone="faint" />
        <Text className="text-xs text-content-muted">
          {followers.toLocaleString()} {followers === 1 ? 'follower' : 'followers'}
        </Text>
      </View>
    </Card>
  );
}
