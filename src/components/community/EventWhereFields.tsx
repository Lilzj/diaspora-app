// Where an event is, on the form that creates one and on the one that changes it. In two parts,
// because the form that creates one asks for the timezone between them.

import React from 'react';
import { Text, View } from 'react-native';
import { TownPicker } from '@/components/forms/TownPicker';
import { Input } from '@/components/Input';
import type { EventPlace } from '@/lib/community/event-place';
import { coordinatesOf } from '@/lib/platform/place-coordinates';

interface EventWhereFieldsProps {
  place: EventPlace;
  onChange: (part: Partial<EventPlace>) => void;
  /** The look of the labels around it, which is not the same on both forms. */
  labelClassName: string;
}

/** The town, from the one shared search of towns in a country, and the part of it. */
export function EventTownFields({
  place,
  onChange,
  labelClassName,
  countryCode,
}: EventWhereFieldsProps & {
  /** Where the event is. Without one the search is of the country somebody lives in. */
  countryCode?: string;
}) {
  return (
    <>
      <TownPicker
        label="City"
        value={place.cityName}
        onChange={(town) => onChange({ cityName: town.cityName, ...coordinatesOf(town) })}
        countryCode={countryCode}
        testID="event-town"
      />
      <View>
        <Text className={labelClassName}>Area / neighborhood</Text>
        <Input
          placeholder="e.g. Rose Hill, Peckham, East Legon"
          value={place.areaName}
          onChangeText={(areaName) => onChange({ areaName })}
          accessibilityLabel="Area / neighborhood"
        />
      </View>
    </>
  );
}

const LINES = [
  { line: 'venueName', label: 'Venue name' },
  { line: 'addressLine', label: 'Address line', placeholder: 'e.g. 12 Royal Road, Rose Hill' },
  { line: 'addressLine2', label: 'Address line 2' },
  { line: 'landmark', label: 'Nearby landmark', placeholder: 'e.g. Opposite the bus station' },
  { line: 'postalCode', label: 'Postcode' },
] as const;

/** The lines of the address. One that the form does not hold is not asked for. */
export function EventAddressFields({ place, onChange, labelClassName }: EventWhereFieldsProps) {
  return (
    <>
      {LINES.filter(({ line }) => place[line] !== undefined).map(({ line, label, ...input }) => (
        <View key={line}>
          <Text className={labelClassName}>{label}</Text>
          <Input
            {...input}
            value={place[line]}
            onChangeText={(value) => onChange({ [line]: value })}
            accessibilityLabel={label}
          />
        </View>
      ))}
    </>
  );
}
