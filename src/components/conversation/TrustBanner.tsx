/**
 * TrustBanner — Full trust profile banner for conversation header
 *
 * Displays: Verification status, rating, response time, reply rate, member since.
 * This is one of Diaspora's competitive advantages.
 */

import React from 'react';
import { View, Text } from 'react-native';
import type { ConversationTrustProfile } from '@/types/conversation';
import { fixedColours } from '@/design-system/tokens';
import { Icon } from '@/components/Icon';
import { Card } from '@/components/Card';
import { Gutter } from '@/components/layout/gutter';
import { countNoun } from '@/lib/domain/value-words';

interface Props {
  trust: ConversationTrustProfile;
  displayName: string;
}

/** Five stars: whole, then a half for a part, then empty. The figure beside it says the rating. */
function StarRating({ rating }: { rating: number }) {
  return (
    <View className="flex-row">
      {Array.from({ length: 5 }, (_, i) =>
        i < Math.floor(rating) ? (
          <Icon key={i} name="star" size="xs" tone="primary" />
        ) : i < rating ? (
          <Icon key={i} name="star-half" size="xs" tone="primary" />
        ) : (
          <Icon key={i} name="star-outline" size="xs" tone="muted" />
        )
      )}
    </View>
  );
}

export function TrustBanner({ trust, displayName }: Props) {
  return (
    <Gutter className="mb-3">
      <Card variant="inset">
        {/* Header Row */}
        <View className="flex-row items-center mb-3">
          {trust.isVerified && (
            <View className="bg-teal-600 rounded-full px-2.5 py-1 mr-2 flex-row items-center gap-1">
              <Icon name="checkmark-circle" size="xs" color={fixedColours.white} />
              <Text className="text-white font-bold text-[11px]">{trust.verificationLabel || 'Diaspora verified'}</Text>
            </View>
          )}
          {trust.reputationLevel && (
            <Text className="text-xs text-success-default font-semibold">{trust.reputationLevel}</Text>
          )}
        </View>

        {/* Stats Grid */}
        <View className="flex-row flex-wrap gap-3">
          {trust.rating !== undefined && trust.rating > 0 && (
            <View className="items-center">
              <StarRating rating={trust.rating} />
              <Text className="text-[11px] text-content-muted font-semibold mt-0.5">
                {trust.rating.toFixed(1)} ({trust.reviewCount ?? 0} {countNoun(trust.reviewCount ?? 0, 'review')})
              </Text>
            </View>
          )}

          {trust.responseTime && (
            <View>
              <View className="flex-row items-center gap-1">
                <Icon name="flash-outline" size="xs" tone="strong" />
                <Text className="text-xs font-bold text-content-strong">{trust.responseTime}</Text>
              </View>
              <Text className="text-[11px] text-content-muted font-semibold">Response time</Text>
            </View>
          )}

          {trust.responseRate !== undefined && trust.responseRate > 0 && (
            <View>
              <Text className="text-xs font-bold text-content-strong">{trust.responseRate}%</Text>
              <Text className="text-[11px] text-content-muted font-semibold">Reply rate</Text>
            </View>
          )}

          {trust.memberSince && (
            <View>
              <Text className="text-xs font-bold text-content-strong">Since {trust.memberSince}</Text>
              <Text className="text-[11px] text-content-muted font-semibold">Member</Text>
            </View>
          )}
        </View>
      </Card>
    </Gutter>
  );
}
