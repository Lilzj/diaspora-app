// Community Life: whose events, and which ones, the tab shows.
// Lifted out of `app/community-life/events.tsx` (FSOLID-001), which composes it.

import React from 'react';
import { useNotification } from '@/providers/notification-provider';
import {  } from 'react-native';
import { Chip } from '@/components/Chip';
import type { EventSearch } from '@/components/screens/community-life-events/useEventSearch';
import type { EventsPlace } from '@/components/screens/community-life-events/useEventsPlace';
import { BleedScrollView } from '@/components/layout/gutter';

interface EventScopeChipsProps {
  eventSearch: EventSearch;
  place: EventsPlace;
}

export function EventScopeChips({ eventSearch, place }: EventScopeChipsProps) {
  const { showAlert } = useNotification();
  const {
    eventScope, setEventScope, eventFree, setEventFree, eventSortBy, setEventSortBy,
  } = eventSearch;
  const { nearbyPoint, isSignedIn } = place;

  return (
    <BleedScrollView className="mb-3">
      {[
        { key: 'all' as const, label: 'All events', available: true },
        { key: 'nearby' as const, label: 'Nearby', icon: 'location-outline' as const, available: nearbyPoint !== null },
        { key: 'communities' as const, label: 'My communities', icon: 'people-outline' as const, available: isSignedIn },
      ]
        .filter((chip) => chip.key !== 'communities' || chip.available)
        .map((chip) => (
          <Chip
            key={chip.key}
            testID={`events-scope-${chip.key}`}
            onPress={() => {
              if (!chip.available) {
                showAlert({
                  type: 'info',
                  title: 'Nearby needs your location',
                  message:
                    'Choose your area or allow location for Diaspora, and events near you will show here.',
                });
                return;
              }
              setEventScope(chip.key);
              if (chip.key !== 'nearby' && eventSortBy === 'nearest') setEventSortBy('date');
            }}
            // Dimmed, not `disabled`: a disabled chip ignores the tap, and the
            // tap that says why would never run.
            className={chip.available ? 'mr-2' : 'mr-2 opacity-50'}
            accessibilityHint={chip.available ? undefined : 'Needs your location'}
            selected={eventScope === chip.key}
            icon={chip.icon}
            size="sm"
            label={chip.label}
          />
        ))}
      <Chip
        testID="events-free"
        onPress={() => setEventFree((current) => !current)}
        selected={eventFree}
        icon="cash-outline"
        size="sm"
        className="mr-2"
        label="Free"
      />
    </BleedScrollView>
  );
}
