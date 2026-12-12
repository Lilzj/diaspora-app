// Community Life: the header, with the place the screen is looking at.
// Lifted out of `app/community-life/events.tsx` (FSOLID-001), which composes it.

import React from 'react';
import { TouchableOpacity, Text } from 'react-native';
import { router } from 'expo-router';
import type { EventsPlace } from '@/components/screens/community-life-events/useEventsPlace';
import { Icon } from '@/components/Icon';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useScreenGutter } from '@/components/layout/gutter';

interface EventsHeaderProps {
  place: EventsPlace;
}

export function EventsHeader({ place }: EventsHeaderProps) {
  const { selectedLocation, placeName, setIsLocationModalOpen } = place;
  const gutter = useScreenGutter();

  return (
    <>
      {/*
        The offline simulator that used to sit here is gone.

        It was a header button reading "🔌 OFFLINE" / "⚡ ONLINE" that flipped
        a local boolean, and it shipped to members. Pressing it did not
        disconnect anything — it swapped three live fetches for fixture arrays
        and raised a banner claiming the fixtures were the member's cached
        data. A control that fakes the one condition a member most needs
        reported accurately has no member-facing purpose; offline is now
        observed rather than chosen.
      */}
      <ScreenHeader
        title="Community Life"
        actions={[{ icon: 'add', label: 'Create', onPress: () => router.push('/create') }]}
      />

      {/*
        The place switcher, directly under the header. It sat under the title
        in a header of its own until Wave 2f (VI-009), its place name in amber,
        which is kept for the screen's one primary action (OD-2).
      */}
      <TouchableOpacity
        onPress={() => setIsLocationModalOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Showing ${placeName}. Choose a town`}
        className="bg-surface-card py-3 flex-row items-center gap-1"
        style={{ paddingHorizontal: gutter }}
        activeOpacity={0.7}
      >
        <Icon name="location-outline" size="xs" tone="secondary" />
        <Text className="text-xs font-bold text-content-primary">
          {placeName} {selectedLocation.flag}
        </Text>
        <Icon name="chevron-down" size="xs" tone="secondary" />
      </TouchableOpacity>
    </>
  );
}
