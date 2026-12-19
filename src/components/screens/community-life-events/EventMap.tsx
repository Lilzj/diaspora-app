// Community Life: the events on a map.
// Lifted out of `app/community-life/events.tsx` (FSOLID-001), which composes it.
//
// Each event is drawn where it is. This drew a made-up town (a river, a road
// grid and a "Green Park") and put the events on five fixed spots in turn, so
// the map showed places it did not know. It is now the app's own map
// (`DiasporaMap`: Google's where the build has a key, the canvas renderer where
// it does not) with a pin at each event's coordinates. An event with no place
// is left off and counted under the map; with none placed, the card says so.
import React, { useMemo, useState } from 'react';
import { View, Text } from 'react-native';
import { router } from 'expo-router';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { DiasporaMap } from '@/components/maps/DiasporaMap';
import { boundsFromCoordinates, boundsToViewport, viewportFromCenter } from '@/lib/maps/geo';
import { eventMarker } from '@/lib/maps/markers';
import type { MapMarker, MapViewport } from '@/types/maps';
import type { Event } from '@/types/community-life';
import type { EventSearch } from '@/components/screens/community-life-events/useEventSearch';
import type {
  CommunityLifeLists,
} from '@/components/screens/community-life-events/useCommunityLifeLists';
import { dateWords } from '@/lib/domain/date-words';

interface EventMapProps {
  eventSearch: EventSearch;
  lists: CommunityLifeLists;
}

/**
 * The events that have a place, as the map's pins: `eventMarker` puts each at its
 * own coordinates (an event's pin is exact) and leaves out one with no place, or
 * with one that defaulted to 0, 0.
 */
export function eventMarkers(events: readonly Event[]): MapMarker[] {
  return events.map((event) => eventMarker(event)).filter((marker): marker is MapMarker => marker !== null);
}

/** Where the map looks: every pin in view, or a single event's neighbourhood. */
export function eventsViewport(markers: readonly MapMarker[]): MapViewport | null {
  if (markers.length === 0) return null;
  if (markers.length === 1) return viewportFromCenter(markers[0].coordinate, 1.5);
  const bounds = boundsFromCoordinates(markers.map((marker) => marker.coordinate));
  return bounds ? boundsToViewport(bounds, 0.25) : null;
}

export function EventMap({ eventSearch, lists }: EventMapProps) {
  const { selectedMapEvent, setSelectedMapEvent } = eventSearch;
  const { eventsList } = lists;

  const markers = useMemo(() => eventMarkers(eventsList), [eventsList]);
  const fitted = useMemo(() => eventsViewport(markers), [markers]);
  // Where the member has panned to, for this list's framing: a new list frames
  // its own events again, with no effect to reset it.
  const [panned, setPanned] = useState<{ fitted: MapViewport; region: MapViewport } | null>(null);
  const region = fitted && panned?.fitted === fitted ? panned.region : fitted;
  const unplaced = eventsList.length - markers.length;

  if (!fitted || !region) {
    return (
      <Card className="mb-4">
        <EmptyState
          icon="map-outline"
          title="No event here has a place on the map"
          message="Their organisers have not set one yet. The list shows every event."
        />
      </Card>
    );
  }

  return (
    <View className="mb-4">
      <Card padding="none" className="relative overflow-hidden h-[340px]">
        <DiasporaMap
          viewport={{ region, onChange: (next) => setPanned({ fitted, region: next }) }}
          overlays={{ markers, clustering: false }}
          interaction={{
            selectedMarkerId: markers.find((marker) => marker.entityId === selectedMapEvent?.id)?.id ?? null,
            // A tap on the map itself clears the choice: `DiasporaMap` sends null for it.
            onSelectMarker: (marker) =>
              setSelectedMapEvent(marker ? eventsList.find((event) => event.id === marker.entityId) ?? null : null),
          }}
          chrome={{ showControls: false }}
          accessibilityLabel={`Map of ${markers.length} ${markers.length === 1 ? 'event' : 'events'}`}
          style={{ flex: 1 }}
        />

        {/* Callout Overlay */}
        {selectedMapEvent && (
          <View className="absolute bottom-4 left-4 right-4 bg-surface-card/95 rounded-2xl p-3 border border-subtle shadow-floating flex-row items-center">
            <View className="flex-1 mr-2">
              <Text className="text-[11px] font-bold text-content-muted uppercase tracking-widest">{selectedMapEvent.category}</Text>
              <Text className="text-xs font-bold text-content-primary leading-tight mt-0.5" numberOfLines={1}>{selectedMapEvent.title}</Text>
              <View className="flex-row items-center gap-1 mt-0.5">
                <Icon name="location-outline" size="xs" tone="muted" />
                <Text className="flex-1 text-[11px] text-content-muted font-bold">
                  {selectedMapEvent.location.areaName} · {dateWords(selectedMapEvent.date, { weekday: true })}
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

      <Text className="text-[11px] text-content-muted font-bold text-center">
        {unplaced > 0
          ? `Tap a pin to see the event. ${unplaced} more ${unplaced === 1 ? 'has' : 'have'} no place on the map; the list shows ${unplaced === 1 ? 'it' : 'them'}.`
          : 'Tap a pin to see the event.'}
      </Text>
    </View>
  );
}
