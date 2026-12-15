// Community Life: the events on a map.
// Lifted out of `app/community-life/events.tsx` (FSOLID-001), which composes it.

import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';
import Svg, { Path, Rect } from 'react-native-svg';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import type { EventSearch } from '@/components/screens/community-life-events/useEventSearch';
import type {
  CommunityLifeLists,
} from '@/components/screens/community-life-events/useCommunityLifeLists';
import { Card } from '@/components/Card';
import { useTheme } from '@/design-system';
import { DRAWN_MAP } from '@/lib/maps/map-palette';

interface EventMapProps {
  eventSearch: EventSearch;
  lists: CommunityLifeLists;
}

export function EventMap({ eventSearch, lists }: EventMapProps) {
  const { selectedMapEvent, setSelectedMapEvent } = eventSearch;
  const { eventsList } = lists;
  // The drawn map follows the scheme: a pale river, white roads and a pale park drew a negative of it in dark (VI-044).
  const ink = DRAWN_MAP[useTheme().colorScheme];

  return (
    <View className="mb-4">
      <Card className="relative overflow-hidden h-[340px]">
        {/* Simulated vector map blocks */}
        <View className="absolute inset-0 bg-surface-muted">
          <Svg height="100%" width="100%">
            {/* River */}
            <Path d="M0,150 Q100,120 200,180 T400,160 L400,240 Q300,220 200,240 T0,200 Z" fill={ink.water} />
            {/* Grid Roads */}
            <Rect x="50" y="0" width="10" height="340" fill={ink.road} />
            <Rect x="200" y="0" width="12" height="340" fill={ink.road} />
            <Rect x="320" y="0" width="8" height="340" fill={ink.road} />
            <Rect x="0" y="100" width="400" height="10" fill={ink.road} />
            <Rect x="0" y="260" width="400" height="12" fill={ink.road} />
            
            {/* Park Block */}
            <Rect x="75" y="20" width="100" height="60" rx="10" fill={ink.park} />
            <Text style={{ position: 'absolute', top: 40, left: 95 }} className="text-[11px] font-bold text-content-muted uppercase tracking-widest">Green Park</Text>
          </Svg>
        </View>

        {/* Interactive Marker Pins */}
        {eventsList.map((item, idx) => {
          const positions = [
            { top: 50, left: 60 },
            { top: 140, left: 180 },
            { top: 70, left: 280 },
            { top: 220, left: 90 },
            { top: 280, left: 240 }
          ];
          const pos = positions[idx % positions.length];
          const isSelected = selectedMapEvent?.id === item.id;
          return (
            <TouchableOpacity
              key={item.id}
              onPress={() => setSelectedMapEvent(item)}
              accessibilityRole="button"
              accessibilityLabel={`Show ${item.title}`}
              accessibilityState={{ selected: isSelected }}
              className="absolute w-8 h-8 items-center justify-center"
              style={{ top: pos.top, left: pos.left }}
            >
              {/* Neutral, larger and darker when chosen: a selection is never amber or red (OD-7). */}
              <Icon name="pin" size={isSelected ? 'lg' : 'md'} tone={isSelected ? 'primary' : 'tertiary'} />
            </TouchableOpacity>
          );
        })}

        {/* Callout Overlay */}
        {selectedMapEvent && (
          <View className="absolute bottom-4 left-4 right-4 bg-surface-card/95 rounded-2xl p-3 border border-subtle shadow-xl flex-row items-center">
            <View className="flex-1 mr-2">
              <Text className="text-[11px] font-bold text-content-muted uppercase tracking-widest">{selectedMapEvent.category}</Text>
              <Text className="text-xs font-bold text-content-primary leading-tight mt-0.5" numberOfLines={1}>{selectedMapEvent.title}</Text>
              <View className="flex-row items-center gap-1 mt-0.5">
                <Icon name="location-outline" size="xs" tone="muted" />
                <Text className="flex-1 text-[11px] text-content-muted font-bold">
                  {selectedMapEvent.location.areaName} · {selectedMapEvent.date}
                </Text>
              </View>
            </View>
            <Button
              label="Details"
              size="sm"
              fullWidth={false}
              onPress={() => router.push(`/community-life/event/${selectedMapEvent.id}`)}
            />
          </View>
        )}
      </Card>
      <Text className="text-[11px] text-content-muted font-bold text-center">Tap a marker to view the event</Text>
    </View>
  );
}
