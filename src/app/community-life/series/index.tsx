// ─────────────────────────────────────────────────────────────────────────────
// Recurring events — discovery (§9)
//
// Series only. One-time events live in the existing B12 events directory and are
// reached from there; §58.2 says extend rather than duplicate, and a second
// events list would be a duplicate.
//
// The list pages, so the screen is one FlashList (FARCH-004, 27 Nov 2026): the
// filters are drawn above the rows, and the rows are recycled as they scroll
// rather than every page staying mounted.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router } from 'expo-router';
import type { ListRenderItemInfo } from '@shopify/flash-list';
import { useTheme } from '@/design-system';
import {
  ChipRow,
  CommunityScreen,
  PrimaryButton,
  SecondaryButton,
  SeriesCard,
} from '@/components/community';
import { ListState } from '@/components/ListState';
import { useCommunityAccess, useSeriesList } from '@/hooks/community-life';
import { useLocationStore } from '@/store/location';
import type { EventSeries } from '@/types/community-advanced';
import { Gutter } from '@/components/layout/gutter';

const STATUSES = [
  { value: '' as const, label: 'All' },
  { value: 'Published' as const, label: 'Live' },
  { value: 'Draft' as const, label: 'Drafts' },
  { value: 'Paused' as const, label: 'Paused' },
];

/** One series. Module-level, so the list keeps a row until its series changes. */
function renderSeries({ item }: ListRenderItemInfo<EventSeries>) {
  return (
    <Gutter className="mb-3">
      <SeriesCard
        series={item}
        onPress={() => router.push(`/community-life/series/${item.seriesId}` as never)}
      />
    </Gutter>
  );
}

export default function SeriesListScreen() {
  const { tokens } = useTheme();
  const access = useCommunityAccess();
  const city = useLocationStore((state) => state.currentLocation?.cityName);

  const [status, setStatus] = useState<'' | 'Published' | 'Draft' | 'Paused'>('');
  const [useCity, setUseCity] = useState(true);

  // **A draft is only ever your own.** The platform answers this listing with
  // published series unless the caller asks for theirs — `IncludeNonPublic` is
  // set from `mine`, and "mine" is read off the token, not the query string. So
  // Drafts and Paused were filters over a list that could not contain either,
  // and a member who had just set up a weekly clinic found nothing under any of
  // the four chips.
  //
  // Nobody else's drafts are visible to you by design, so these two chips imply
  // `mine` rather than needing a switch of their own.
  const isOwnOnly = status === 'Draft' || status === 'Paused';

  const params = useMemo(
    () => ({
      status: status || undefined,
      mine: isOwnOnly || undefined,
      cityName: useCity ? (city ?? undefined) : undefined,
    }),
    [status, isOwnOnly, useCity, city]
  );

  const {
    series,
    isLoading,
    isError,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch,
  } = useSeriesList(params);

  return (
    <CommunityScreen
      title="Recurring events"
      subtitle={city && useCity ? `In ${city}` : 'Everywhere'}
      load={{ isLoading, error: isError ? error : null, onRetry: refetch, onRefresh: refetch }}
      list={{
        data: series,
        keyExtractor: (item) => item.seriesId,
        renderItem: renderSeries,
        // The shell draws the list's loading and error; the list says when it is empty.
        ListEmptyComponent: (
          <Gutter>
            <ListState
              isEmpty
              empty={{
                icon: 'repeat-outline',
                title: 'No recurring events',
                message:
                  'Weekly meetups, monthly meetings and fortnightly matches all show up here once somebody sets one up.',
                action: access.canCreateSeries
                  ? { label: 'Set one up', onPress: () => router.push('/community-life/series/create') }
                  : undefined,
              }}
            />
          </Gutter>
        ),
        ListFooterComponent: (
          <Gutter>
            {hasNextPage && series.length > 0 ? (
              <View className="mt-2 mb-4">
                {isFetchingNextPage ? (
                  <View className="py-4 items-center" accessibilityLabel="Loading more">
                    <ActivityIndicator size="small" color={tokens.color.primary[500]} />
                  </View>
                ) : (
                  <SecondaryButton label="Show more" onPress={() => void fetchNextPage()} />
                )}
              </View>
            ) : null}

            {access.canCreateSeries && series.length > 0 ? (
              <View className="mt-4">
                <PrimaryButton
                  label="Create a recurring event"
                  icon="add"
                  onPress={() => router.push('/community-life/series/create')}
                />
              </View>
            ) : null}
          </Gutter>
        ),
      }}
    >
      <Gutter className="pt-4 pb-4">
        <ChipRow
          accessibilityLabel="Filter by status"
          options={STATUSES}
          value={status}
          onChange={setStatus}
        />
        {city ? (
          <View className="flex-row mt-1">
            <ChipRow
              accessibilityLabel="Filter by location"
              options={[
                { value: 'city' as const, label: `In ${city}` },
                { value: 'anywhere' as const, label: 'Anywhere' },
              ]}
              value={useCity ? 'city' : 'anywhere'}
              onChange={(value) => setUseCity(value === 'city')}
            />
          </View>
        ) : null}
      </Gutter>
    </CommunityScreen>
  );
}
