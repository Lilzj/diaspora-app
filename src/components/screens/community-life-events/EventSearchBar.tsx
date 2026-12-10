// Community Life: the Events tab's search box and list or map toggle.
// Lifted out of `app/community-life/events.tsx` (FSOLID-001), which composes it.

import React from 'react';
import { View, TouchableOpacity } from 'react-native';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import type { EventSearch } from '@/components/screens/community-life-events/useEventSearch';
import type { EventsPlace } from '@/components/screens/community-life-events/useEventsPlace';

interface EventSearchBarProps {
  eventSearch: EventSearch;
  place: EventsPlace;
}

export function EventSearchBar({ eventSearch, place }: EventSearchBarProps) {
  const { eventQuery, setEventQuery, setViewMode, viewMode, setSelectedMapEvent } = eventSearch;
  const { placeName } = place;

  return (
    <View className="flex-row gap-3 mb-4">
      <Input
        variant="search"
        placeholder={`Search events in ${placeName}...`}
        value={eventQuery}
        onChangeText={setEventQuery}
        className="flex-1"
      />

      {/* View Toggles */}
      <TouchableOpacity
        onPress={() => {
          setViewMode(viewMode === 'list' ? 'map' : 'list');
          setSelectedMapEvent(null);
        }}
        accessibilityRole="button"
        accessibilityLabel="Show events on a map"
        accessibilityState={{ selected: viewMode === 'map' }}
        className="bg-surface-card border border-subtle w-12 h-12 rounded-2xl items-center justify-center shadow-sm"
      >
        <Icon name={viewMode === 'list' ? 'map-outline' : 'list-outline'} size="sm" tone="secondary" />
      </TouchableOpacity>
    </View>
  );
}
