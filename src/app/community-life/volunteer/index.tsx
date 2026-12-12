// ─────────────────────────────────────────────────────────────────────────────
// Volunteer discovery (§18)
//
// The list pages, so the screen is one FlashList (FARCH-004, 27 Nov 2026): the
// filters are drawn above the rows, and the rows are recycled as they scroll
// rather than every page staying mounted.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router } from 'expo-router';
import type { ListRenderItemInfo } from '@shopify/flash-list';
import { useTheme } from '@/design-system';
import {
  ChipRow,
  CommunityScreen,
  OpportunityCard,
  PrimaryButton,
  SecondaryButton,
} from '@/components/community';
import { ListState } from '@/components/ListState';
import { useOpportunities } from '@/hooks/community-life';
import { useLocationStore } from '@/store/location';
import { trackCommunityEvent } from '@/lib/platform/community-analytics';
import type { VolunteerOpportunity } from '@/types/community-advanced';
import { Input } from '@/components/Input';
import { Gutter } from '@/components/layout/gutter';

const CAUSES = [
  { value: '', label: 'All causes' },
  { value: 'Community Events', label: 'Events' },
  { value: 'Education', label: 'Education' },
  { value: 'Elder Care', label: 'Elder care' },
  { value: 'Legal Support', label: 'Legal' },
  { value: 'Food', label: 'Food' },
  { value: 'Health', label: 'Health' },
];

/** One opportunity. Module-level, so the list keeps a row until its opportunity changes. */
function renderOpportunity({ item }: ListRenderItemInfo<VolunteerOpportunity>) {
  return (
    <Gutter className="mb-3">
      <OpportunityCard
        opportunity={item}
        onPress={() => router.push(`/community-life/volunteer/${item.opportunityId}` as never)}
      />
    </Gutter>
  );
}

export default function VolunteerListScreen() {
  const { tokens } = useTheme();
  const city = useLocationStore((state) => state.currentLocation?.cityName);

  const [query, setQuery] = useState('');
  const [cause, setCause] = useState('');
  const [useCity, setUseCity] = useState(true);
  const [openOnly, setOpenOnly] = useState(true);

  useEffect(() => {
    trackCommunityEvent('community.life.viewed', { surface: 'volunteer' });
  }, []);

  const params = useMemo(
    () => ({
      query: query.trim() || undefined,
      cause: cause || undefined,
      cityName: useCity ? (city ?? undefined) : undefined,
      state: openOnly ? 'Published' : undefined,
    }),
    [query, cause, useCity, city, openOnly]
  );

  const {
    opportunities,
    isLoading,
    isError,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch,
  } = useOpportunities(params);

  return (
    <CommunityScreen
      title="Volunteering"
      subtitle={city && useCity ? `Around ${city}` : 'Everywhere'}
      load={{ isLoading, error: isError ? error : null, onRetry: refetch, onRefresh: refetch }}
      // A clipboard, as the dashboard marks your shifts: a record of what you
      // signed up for. It was a person, which read as your account.
      headerActions={[
        { icon: 'clipboard-outline', label: 'My volunteering', onPress: () => router.push('/community-life/volunteer/dashboard') },
      ]}
      sticky={
        <Gutter
          style={{
            backgroundColor: tokens.color.surface.card,
            borderBottomColor: tokens.color.border.default,
          }}
          className="border-b py-3"
        >
          <Input
            variant="search"
            accessibilityLabel="Search volunteer opportunities"
            value={query}
            onChangeText={setQuery}
            placeholder="Stewarding, teaching, driving…"
            returnKeyType="search"
          />
        </Gutter>
      }
      list={{
        data: opportunities,
        keyExtractor: (opportunity) => opportunity.opportunityId,
        renderItem: renderOpportunity,
        // The shell draws the list's loading and error; the list says when it is empty.
        ListEmptyComponent: (
          <Gutter>
            <ListState
              isEmpty
              empty={{
                icon: 'hand-left-outline',
                title: 'Nothing to volunteer for right now',
                message:
                  query || cause
                    ? 'Try widening your filters.'
                    : 'When a community near you needs help, it will show up here.',
                action:
                  query || cause
                    ? {
                        label: 'Clear filters',
                        onPress: () => {
                          setQuery('');
                          setCause('');
                        },
                      }
                    : undefined,
              }}
            />
          </Gutter>
        ),
        ListFooterComponent: (
          <Gutter>
            {hasNextPage && opportunities.length > 0 ? (
              <View className="mb-4">
                {isFetchingNextPage ? (
                  <View className="py-4 items-center" accessibilityLabel="Loading more">
                    <ActivityIndicator size="small" color={tokens.color.primary[500]} />
                  </View>
                ) : (
                  <SecondaryButton label="Show more" onPress={() => void fetchNextPage()} />
                )}
              </View>
            ) : null}

            <View className="mt-2">
              <PrimaryButton
                label="My volunteering"
                icon="person-circle-outline"
                onPress={() => router.push('/community-life/volunteer/dashboard')}
              />
            </View>
          </Gutter>
        ),
      }}
    >
      <Gutter className="pt-4 pb-4">
        <ChipRow accessibilityLabel="Filter by cause" options={CAUSES} value={cause} onChange={setCause} />
        <View className="flex-row mt-1">
          <ChipRow
            accessibilityLabel="Filter by availability"
            options={[
              { value: 'open' as const, label: 'Open now' },
              { value: 'all' as const, label: 'Everything' },
            ]}
            value={openOnly ? 'open' : 'all'}
            onChange={(value) => setOpenOnly(value === 'open')}
          />
        </View>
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
