// Community Life: how far, how soon, and in what order.
// Lifted out of `app/community-life/events.tsx` (FSOLID-001), which composes it.

import React from 'react';
import { View, Text } from 'react-native';
import { FilterChips } from '@/components/Chip';
import { EVENT_RADII_KM } from '@/lib/domain/events-nearby';
import type { EventSearch } from '@/components/screens/community-life-events/useEventSearch';

const RADIUS_OPTIONS = EVENT_RADII_KM.map((radius) => ({ value: String(radius), label: `${radius} km` }));

const TIMING_OPTIONS = [
  { value: 'all' as const, label: 'Anytime' },
  { value: 'today' as const, label: 'Today' },
  { value: 'tomorrow' as const, label: 'Tomorrow' },
  { value: 'weekend' as const, label: 'Weekend' },
];

interface EventFiltersProps {
  eventSearch: EventSearch;
}

export function EventFilters({ eventSearch }: EventFiltersProps) {
  const {
    eventScope, eventRadiusKm, setEventRadiusKm, eventTimeFilter, setEventTimeFilter, eventSortBy,
    setEventSortBy,
  } = eventSearch;

  return (
    <View className="bg-surface-card border border-subtle rounded-3xl p-4 mb-3 gap-3">
      {/* How far, when the list is the circle around the member */}
      {eventScope === 'nearby' ? (
        <View className="flex-row justify-between items-center border-b border-faint pb-2.5">
          <Text className="text-[11px] font-bold text-content-muted uppercase">Within</Text>
          <FilterChips
            options={RADIUS_OPTIONS}
            value={String(eventRadiusKm)}
            onChange={(radius) => setEventRadiusKm(Number(radius))}
            size="sm"
            scroll={false}
            accessibilityLabel="Within"
            className="flex-1 justify-end ml-3"
          />
        </View>
      ) : null}

      {/* Sort — Nearest only when there is a point to measure from */}
      <View className="flex-row justify-between items-center">
        <Text className="text-[11px] font-bold text-content-muted uppercase">Sort</Text>
        <FilterChips
          options={[
            { value: 'date' as const, label: 'Soonest' },
            ...(eventScope === 'nearby' ? [{ value: 'nearest' as const, label: 'Nearest' }] : []),
            { value: 'popular' as const, label: 'Popular' },
            { value: 'recently_added' as const, label: 'Newest' },
          ]}
          value={eventSortBy}
          onChange={setEventSortBy}
          size="sm"
          scroll={false}
          accessibilityLabel="Sort"
          className="flex-1 justify-end ml-3"
        />
      </View>

      {/* Time filter — sent as an explicit start window, not a bucket */}
      <View className="flex-row justify-between items-center border-t border-faint pt-2.5">
        <Text className="text-[11px] font-bold text-content-muted uppercase">Timing</Text>
        <FilterChips
          options={TIMING_OPTIONS}
          value={eventTimeFilter}
          onChange={setEventTimeFilter}
          size="sm"
          scroll={false}
          accessibilityLabel="Timing"
          className="flex-1 justify-end ml-3"
        />
      </View>
    </View>
  );
}
