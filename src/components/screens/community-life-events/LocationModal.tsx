// Community Life: choosing the town the screen looks at.
// Lifted out of `app/community-life/events.tsx` (FSOLID-001), which composes it.

import React from 'react';
import { Button } from '@/components/Button';
import { TownPicker } from '@/components/forms/TownPicker';
import { Sheet } from '@/components/overlays/AppModal';
import type { EventsPlace } from '@/components/screens/community-life-events/useEventsPlace';

interface LocationModalProps {
  place: EventsPlace;
}

export function LocationModal({ place }: LocationModalProps) {
  const {
    setChosenLocation, selectedLocation, isLocationModalOpen, setIsLocationModalOpen,
  } = place;

  return (
    <Sheet
      visible={isLocationModalOpen}
      onClose={() => setIsLocationModalOpen(false)}
      title="Choose a town"
      testID="events-location-sheet"
    >
      {/* The shared town search, in the country being browsed. */}
      <TownPicker
        label={selectedLocation.country ? `Town in ${selectedLocation.country}` : 'Town or city'}
        value={selectedLocation.city}
        countryCode={selectedLocation.countryCode || undefined}
        onChange={(town) => {
          setChosenLocation({ ...selectedLocation, city: town.cityName });
          setIsLocationModalOpen(false);
        }}
        testID="events-town"
      />
      {selectedLocation.city ? (
        <Button
          label={selectedLocation.country
            ? `Show all of ${selectedLocation.country}`
            : 'Show every town'}
          variant="ghost"
          size="sm"
          fullWidth={false}
          className="self-start"
          onPress={() => {
            setChosenLocation({ ...selectedLocation, city: '' });
            setIsLocationModalOpen(false);
          }}
        />
      ) : null}
    </Sheet>
  );
}
