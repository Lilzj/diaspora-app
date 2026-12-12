// Community Life: the banner that says the screen is not refreshing while offline.
// Lifted out of `app/community-life/events.tsx` (FSOLID-001), which composes it.

import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Icon } from '@/components/Icon';
import type {
  CommunityLifeLists,
} from '@/components/screens/community-life-events/useCommunityLifeLists';
import { fixedColours } from '@/design-system/tokens';
import { Gutter } from '@/components/layout/gutter';

interface OfflineBannerProps {
  lists: CommunityLifeLists;
}

export function OfflineBanner({ lists }: OfflineBannerProps) {
  const { isRetrying, handleRetryConnection } = lists;

  return (
    <Gutter className="bg-warning-solid py-2 flex-row justify-between items-center z-20">
      <View className="flex-row items-center gap-2">
        {/* White on the solid warning fill, the same in either scheme. */}
        <Icon name="cloud-offline-outline" size="xs" color={fixedColours.white} />
        {/*
          Was "Offline Mode (Using Cached Data)". There is no cache: the
          lists live in `useState` and are empty on a cold start. The banner
          now says what is actually true — the screen is not refreshing —
          rather than vouching for data that may not exist.
        */}
        <Text className="text-white text-xs font-bold">Offline — this screen is not refreshing</Text>
      </View>
      <TouchableOpacity
        onPress={handleRetryConnection}
        className="bg-surface-card/20 px-3 py-1 rounded-lg"
        disabled={isRetrying}
      >
        {isRetrying ? (
          <ActivityIndicator size="small" color={fixedColours.white} />
        ) : (
          <Text className="text-white text-[11px] font-bold uppercase">Retry</Text>
        )}
      </TouchableOpacity>
    </Gutter>
  );
}
