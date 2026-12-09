// Discover: the lister's origin country filter.
// Lifted out of `app/(tabs)/discover.tsx` (FSOLID-001), which composes it.

import React from 'react';
import { View, Text } from 'react-native';
import { FilterChips } from '@/components/Chip';
import type { OriginFilter } from '@/components/screens/discover/useOriginFilter';

interface OriginCountryFilterProps {
  origin: OriginFilter;
}

/** The value of the "All Countries" chip: an empty string, which no country code is. */
const ALL = '';

export function OriginCountryFilter({ origin }: OriginCountryFilterProps) {
  const { selectedCountryCode, setSelectedCountryCode, availableCountries } = origin;

  return (
    <View className="mb-6">
      <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-3">
        Lister's Origin Country
      </Text>
      <FilterChips
        options={[
          { value: ALL, label: 'All Countries' },
          ...availableCountries.map((c) => ({ value: c.code, label: `${c.flag} ${c.name}`.trim() })),
        ]}
        value={selectedCountryCode ?? ALL}
        onChange={(code) => setSelectedCountryCode(code === ALL || code === selectedCountryCode ? null : code)}
        size="sm"
        accessibilityLabel="Lister's origin country"
      />
    </View>
  );
}
