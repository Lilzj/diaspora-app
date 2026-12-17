import React from 'react';
import { View, Text } from 'react-native';
import { palettes } from '@/design-system';
import { Icon, type IconName, type IconTone } from './Icon';
import type { ReputationLevel } from '@/types/reputation';

export interface TrustBadgeData {
  id: string;
  label: string;
  /** Drawn in the label's colour: `iconTone`, or `iconColor` where no tone matches it. */
  icon: IconName;
  iconTone?: IconTone;
  iconColor?: string;
  bgColor: string;
  textColor: string;
  borderColor: string;
}

interface ProfileLike {
  name?: string;
  isVerified?: boolean;
  reputationLevel?: string;
  yearsOnPlatform?: number;
  responseTime?: string;
  /** Only its length is read here, so the element type is nobody's business. */
  countryVerifications?: unknown[];
  countryVerificationsCount?: number;
  totalHelpfulVotes?: number;
  guidesPublished?: number;
  providerVerified?: boolean;
}

interface CommunityTrustBadgeProps {
  profile: ProfileLike;
  limit?: number;
  size?: 'sm' | 'md';
}

export function CommunityTrustBadge({ profile, limit, size = 'sm' }: CommunityTrustBadgeProps) {
  const badges: TrustBadgeData[] = [];

  // 1. Country Verification
  const hasCountryVerification = 
    (profile.countryVerifications && profile.countryVerifications.length > 0) ||
    (profile.countryVerificationsCount && profile.countryVerificationsCount > 0);
  if (hasCountryVerification) {
    badges.push({
      id: 'country_verified',
      label: 'Country Verified',
      icon: 'shield-checkmark-outline',
      iconTone: 'success',
      bgColor: 'bg-surface-muted', // Forest Teal light tint
      textColor: 'text-success-default',
      borderColor: 'border-subtle'
    });
  }

  // 2. Reputation Levels. Neutral, as `ReputationBadge` draws every level: a level is
  // not an outcome, and amber is the one primary action's (OD-2). Community Expert
  // was amber and Trusted Contributor info blue (Wave 3).
  if (profile.reputationLevel === 'CommunityExpert' || profile.reputationLevel === 'CommunityAmbassador') {
    badges.push({
      id: 'community_expert',
      label: 'Community Expert',
      icon: 'star-outline',
      iconTone: 'secondary',
      bgColor: 'bg-surface-muted',
      textColor: 'text-content-secondary',
      borderColor: 'border-subtle'
    });
  } else if (profile.reputationLevel === 'TrustedContributor') {
    badges.push({
      id: 'trusted_contributor',
      label: 'Trusted Contributor',
      icon: 'ribbon-outline',
      iconTone: 'secondary',
      bgColor: 'bg-surface-muted',
      textColor: 'text-content-secondary',
      borderColor: 'border-subtle'
    });
  }

  // 3. Verified Service Provider
  if (profile.providerVerified) {
    badges.push({
      id: 'service_provider',
      label: 'Verified Provider',
      icon: 'home-outline',
      // The icon keeps its coral, a mark. The words are the secondary text colour: coral
      // words read 2.6:1 on the muted surface in light (RC-7).
      iconColor: palettes.accent[400],
      bgColor: 'bg-surface-muted', // Warm coral light tint
      textColor: 'text-content-secondary',
      borderColor: 'border-subtle'
    });
  }

  // 4. Guide Author
  if (profile.guidesPublished && profile.guidesPublished > 0) {
    badges.push({
      id: 'guide_author',
      label: 'Guide Author',
      icon: 'book-outline',
      iconTone: 'info',
      bgColor: 'bg-surface-muted',
      textColor: 'text-info-default',
      borderColor: 'border-subtle'
    });
  }

  // 5. Years in Community
  if (profile.yearsOnPlatform && profile.yearsOnPlatform > 0) {
    const yrs = profile.yearsOnPlatform;
    badges.push({
      id: 'years_in_community',
      label: `${yrs} Yr${yrs > 1 ? 's' : ''} in Community`,
      icon: 'people-outline',
      iconTone: 'secondary',
      bgColor: 'bg-surface-muted',
      textColor: 'text-content-secondary',
      borderColor: 'border-subtle'
    });
  }

  // 6. Responds Quickly
  if (profile.responseTime === 'Immediate' || profile.responseTime === 'Fast') {
    badges.push({
      id: 'responds_quickly',
      label: 'Responds Quickly',
      icon: 'chatbubble-outline',
      iconTone: 'success',
      bgColor: 'bg-surface-muted',
      textColor: 'text-success-default',
      borderColor: 'border-subtle'
    });
  }

  // 7. Helped Members
  if (profile.totalHelpfulVotes && profile.totalHelpfulVotes > 0) {
    badges.push({
      id: 'helped_members',
      label: `Helped ${profile.totalHelpfulVotes.toLocaleString()}`,
      icon: 'heart',
      iconTone: 'error',
      bgColor: 'bg-surface-muted',
      textColor: 'text-error-default',
      borderColor: 'border-subtle'
    });
  }

  // Fallback: If no badges but user is generally verified
  if (badges.length === 0 && profile.isVerified) {
    badges.push({
      id: 'verified_general',
      label: 'Verified Member',
      icon: 'checkmark-circle',
      iconTone: 'tertiary',
      bgColor: 'bg-surface-background',
      textColor: 'text-content-tertiary',
      borderColor: 'border-subtle'
    });
  }

  const displayedBadges = limit ? badges.slice(0, limit) : badges;

  if (displayedBadges.length === 0) return null;

  const badgeTextSize = size === 'md' ? 'text-xs' : 'text-[11px]';
  const containerPadding = size === 'md' ? 'px-2 py-0.5 rounded-lg border mr-2 mb-1.5' : 'px-1.5 py-0.5 rounded-xs border mr-1.5 mb-1';

  return (
    <View className="flex-row flex-wrap items-center">
      {displayedBadges.map((badge) => (
        <View
          key={badge.id}
          className={`flex-row items-center ${badge.bgColor} ${badge.borderColor} ${containerPadding}`}
        >
          {/* The label's colour, so the mark is not default black in dark mode (VI-092). */}
          <Icon name={badge.icon} size="xs" tone={badge.iconTone} color={badge.iconColor} style={{ marginRight: 4 }} />
          <Text className={`${badgeTextSize} font-bold uppercase tracking-wider ${badge.textColor}`}>
            {badge.label}
          </Text>
        </View>
      ))}
    </View>
  );
}
