// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Community statistics (Frontend Phase 13, §29)
//
// §29's requirements, each visible on this screen:
//
//   Loading, Data unavailable, freshness, period and scope are all explicit. The
//   period is a control rather than a caption, so a member can check whether a
//   figure holds over a longer window — which is the question a surprising number
//   invites.
//
//   Every figure is counted by the platform (`GET /communities/{id}/statistics`,
//   since 20 Oct 2026). What it cannot count it names, with a reason, and the
//   panel lists those under "Not counted" rather than drawing a zero.
//
//   The restricted metric is present only when the *server* said this caller may
//   see it. It is omitted from the response otherwise — not nulled — so this screen
//   has no code path that could reveal that a private metric exists.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { router, useLocalSearchParams } from 'expo-router';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useTheme } from '@/design-system';
import type { StatisticsPeriod } from '@/types/community-directory';
import { useCommunity, useCommunityStatistics } from '@/hooks/communities';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { trackCommunityEvent } from '@/lib/community/analytics';
import { useBottomInset } from '@/components/layout/bottom-inset';
import {
  CommunityStatisticsPanel,
  CommunityUnavailablePanel,
  StatisticsPeriodSelector,
  communityOriginLabel,
} from '@/components/community-directory';
import { useScreenGutter } from '@/components/layout/gutter';

export default function CommunityStatisticsScreen() {
  // The guard rail: the phone's gesture area plus breathing room.
  const gutter = useScreenGutter();
  const bottomInset = useBottomInset();

  const { tokens } = useTheme();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const isOnline = useConnectivityStore((s) => s.isOnline);

  const [period, setPeriod] = useState<StatisticsPeriod>('30d');

  const community = useCommunity(slug);
  const statistics = useCommunityStatistics(community.data?.id, period);

  React.useEffect(() => {
    if (community.data) {
      trackCommunityEvent('community.statistics.viewed', {
        communityId: community.data.id,
        period,
      });
    }
  }, [community.data, period]);

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={{ backgroundColor: tokens.color.surface.background }} className="flex-1">
      <ScreenHeader
        title="In numbers"
        subtitle={community.data ? `${community.data.name} · ${communityOriginLabel(community.data)}` : undefined}
        actions={[
          // Frontend Phase 15. The same figures over time — trends, comparison
          // baselines and drill-down, which this snapshot shape has no room for.
          // One request feeds both screens through `lib/analytics/adapters.ts`, so
          // the member count here and there is the same number.
          {
            icon: 'trending-up-outline',
            label: 'See how these figures changed over time',
            onPress: () =>
              router.push(community.data?.id ? `/analytics/community/${community.data.id}` : '/analytics'),
          },
          {
            icon: 'git-compare-outline',
            label: 'Compare with other communities',
            onPress: () => router.push('/community/compare'),
          },
        ]}
      />

      <ScrollEndScrollView contentContainerStyle={{ paddingVertical: 16, paddingHorizontal: gutter, paddingBottom: bottomInset }}>
        <View className="mb-4">
          <Text
            accessibilityRole="header"
            style={{ color: tokens.color.text.placeholder }}
            className="text-[11px] font-bold uppercase tracking-widest mb-2"
          >
            Period
          </Text>
          <StatisticsPeriodSelector value={period} onChange={setPeriod} />
        </View>

        {statistics.isLoading ? (
          <CommunityUnavailablePanel reason="loading" subject="these figures" />
        ) : statistics.unavailable ? (
          <CommunityUnavailablePanel
            reason={isOnline ? statistics.unavailable : 'offline'}
            subject="this community’s figures"
            onAction={() => void statistics.refetch()}
          />
        ) : statistics.data ? (
          <CommunityStatisticsPanel statistics={statistics.data} />
        ) : null}
      </ScrollEndScrollView>
    </SafeAreaView>
  );
}
