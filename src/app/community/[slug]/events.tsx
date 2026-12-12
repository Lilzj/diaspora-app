// Diaspora Platform — /community/[slug]/events (§21, §53)
//
// Since 21 Oct 2026 an event can be posted *in* a community, so this list is
// exact: `GET /community-life/events?communityId=`. It no longer goes through
// `CommunityContentScreen`'s country-of-origin projection, which could not
// assemble events for a community covering more than one country at all.

import React from 'react';
import { ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Gutter } from '@/components/layout/gutter';

import { useTheme } from '@/design-system';
import { useCommunity } from '@/hooks/communities';
import {
  CommunityEventsSection,
  CommunityUnavailablePanel,
} from '@/components/community-directory';

export default function CommunityEventsRoute() {
  const { tokens } = useTheme();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const community = useCommunity(slug);

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={{ backgroundColor: tokens.color.surface.background }} className="flex-1">
      <ScreenHeader title="Events" subtitle={community.data ? `Posted in ${community.data.name}` : undefined} />

      <ScrollView contentContainerStyle={{ paddingBottom: 48, paddingTop: 16 }}>
        {community.isLoading ? (
          <Gutter>
            <CommunityUnavailablePanel reason="loading" subject="events" />
          </Gutter>
        ) : community.unavailable ? (
          <Gutter>
            <CommunityUnavailablePanel
              reason={community.unavailable}
              subject="events"
              detail={community.data?.statusReason}
              gapKey="communityProfile"
              onAction={
                community.unavailable === 'not-found'
                  ? () => router.replace('/community')
                  : () => void community.refetch()
              }
            />
          </Gutter>
        ) : (
          <CommunityEventsSection
            communityId={community.data?.id}
            communityName={community.data?.name}
            limit={50}
            hideHeading
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
