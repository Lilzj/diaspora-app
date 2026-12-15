// Discover: the header. The place and map toggle, the search box, and what a search sentence
// from Home was read as. Lifted out of `app/(tabs)/discover.tsx` (FSOLID-001), which composes it.

import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { describeSentence } from '@/lib/platform/search-sentence';
import { TourSpotlight } from '@/components/explore/TourProvider';
import { DiscoverPlaceHeader } from '@/components/explore/DiscoverPlaceHeader';
import { IconButton } from '@/components/IconButton';
import { Input } from '@/components/Input';
import type { DiscoverSearch } from '@/components/screens/discover/useDiscoverSearch';
import type { DiscoverView } from '@/components/screens/discover/useDiscoverView';
import { Card } from '@/components/Card';
import { Gutter } from '@/components/layout/gutter';

interface DiscoverHeaderProps {
  search: DiscoverSearch;
  view: DiscoverView;
}

export function DiscoverHeader({ search, view }: DiscoverHeaderProps) {
  const {
    activeLocation, sentence, searchQuery, setSearchQuery, activeTab, clearSentence,
  } = search;
  const { setIsLocationSelectorOpen, setIsFilterModalOpen, isMapView, setIsMapView } = view;

  return (
    <Gutter className="bg-surface-card border-b border-faint py-4 shadow-sm shadow-neutral-100">
      
      {/* Top Header Location & Toggle */}
      <DiscoverPlaceHeader
        location={activeLocation}
        isMapView={isMapView}
        onOpenPlace={() => setIsLocationSelectorOpen(true)}
        onToggleMap={() => setIsMapView(!isMapView)}
      />

      {/* Universal Search Input */}
      {/* Spotlight target for the jobs, housing and marketplace tours. The
          three of them run on this screen with a different `?tab=`, so the
          anchors are the screen's own controls rather than one per vertical. */}
      <TourSpotlight spotlightKey="discover_search">
        <Input
          variant="search"
          placeholder={`Search ${activeTab.toLowerCase()} near you...`}
          value={searchQuery}
          onChangeText={setSearchQuery}
          trailing={
            <TourSpotlight spotlightKey="discover_filters">
              <View className="border-l border-subtle pl-3">
                <IconButton icon="options-outline" label="Filters and sort" onPress={() => setIsFilterModalOpen(true)} />
              </View>
            </TourSpotlight>
          }
        />
      </TourSpotlight>

      {/* What a search sentence from Home was understood as (5 Nov 2026), so a
          wrong reading can be seen and cleared. */}
      {sentence ? (
        <Card
          variant="inset"
          padding="none"
          className="flex-row items-center mt-3 px-3 py-2"
          testID="discover-sentence"
          accessibilityLiveRegion="polite"
        >
          <View className="flex-1">
            <Text className="text-[11px] text-content-muted" numberOfLines={1}>
              You searched “{sentence.said}”
            </Text>
            <Text className="text-xs font-bold text-content-strong" numberOfLines={2}>
              {describeSentence(sentence, activeLocation.countryCode)}
            </Text>
            {sentence.place?.kind === 'town' && sentence.place.source === 'google' ? (
              <Text className="text-[11px] text-content-muted mt-0.5">Place found with Google Maps</Text>
            ) : null}
          </View>
          {sentence.place?.kind === 'near-me-unknown' ? (
            <TouchableOpacity
              onPress={() => setIsLocationSelectorOpen(true)}
              accessibilityRole="button"
              className="pl-3 py-1"
            >
              {/* Actions in place, so neutral: amber is the one primary action's (OD-2, Wave 3h). */}
              <Text className="text-xs font-bold text-content-secondary">Set location</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            onPress={clearSentence}
            accessibilityRole="button"
            accessibilityLabel="Clear this search"
            className="pl-3 py-1"
          >
            <Text className="text-xs font-bold text-content-secondary">Clear</Text>
          </TouchableOpacity>
        </Card>
      ) : null}
    </Gutter>
  );
}
