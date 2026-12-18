// Discover: the Housing tab's filters.
// Lifted out of `app/(tabs)/discover.tsx` (FSOLID-001), which composes it.

import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Chip, FilterChips } from '@/components/Chip';
import { ChoiceCard } from '@/components/ChoiceCard';
import { Input } from '@/components/Input';
import { SegmentedControl } from '@/components/SegmentedControl';
import { amountInputText } from '@/lib/platform/discover-filters';
import type { HousingSheet } from '@/components/screens/discover/useHousingSheet';
import type { DiscoverSearch } from '@/components/screens/discover/useDiscoverSearch';
import { valueWords } from '@/lib/domain/value-words';

/** At least this many. Tapping the chosen one again clears it. */
const BEDROOM_SEGMENTS = [1, 2, 3, 4].map((num) => ({ value: String(num), label: `${num}+` }));
const BATHROOM_SEGMENTS = [1, 2, 3].map((num) => ({ value: String(num), label: `${num}+` }));

const FURNISHED_OPTIONS = ['All', 'Furnished', 'Unfurnished', 'Partially Furnished'].map((opt) => ({
  value: opt,
  label: valueWords(opt),
}));

interface HousingFiltersProps {
  housingSheet: HousingSheet;
  search: DiscoverSearch;
}

export function HousingFilters({ housingSheet, search }: HousingFiltersProps) {
  const {
    rentMin, setRentMin, rentMax, setRentMax, bathroomsCount, setBathroomsCount, furnishedStatus,
    setFurnishedStatus, filterBillsIncluded, setFilterBillsIncluded, filterInternetIncluded,
    setFilterInternetIncluded, filterParkingAvailable, setFilterParkingAvailable,
    filterVerifiedHost, setFilterVerifiedHost, selectedLifestyleMatches,
    setSelectedLifestyleMatches,
  } = housingSheet;
  const { priceCurrency, bedroomsCount, setBedroomsCount } = search;

  return (
    <ScrollView className="max-h-[300px]" showsVerticalScrollIndicator={false}>
      {/* Price range input. It names its currency, because the
          search only compares rents written in one. */}
      <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-2.5">
        {priceCurrency ? `Price Range (${priceCurrency}, Monthly)` : 'Price Range (Monthly)'}
      </Text>
      {priceCurrency ? (
        <View className="flex-row items-center gap-3 mb-5">
          <Input
            size="sm"
            placeholder="Min Price"
            value={rentMin}
            onChangeText={(text) => setRentMin(amountInputText(text))}
            keyboardType="numeric"
            accessibilityLabel={`Minimum monthly rent in ${priceCurrency}`}
            className="flex-1"
          />
          <Text className="text-content-muted">-</Text>
          <Input
            size="sm"
            placeholder="Max Price"
            value={rentMax}
            onChangeText={(text) => setRentMax(amountInputText(text))}
            keyboardType="numeric"
            accessibilityLabel={`Maximum monthly rent in ${priceCurrency}`}
            className="flex-1"
          />
        </View>
      ) : (
        <Text className="text-xs text-content-secondary mb-5">
          Rent can't be filtered here yet, because we don't know which currency this country's homes are priced in.
        </Text>
      )}

      {/* Rooms filters */}
      <View className="flex-row gap-4 mb-5">
        <View className="flex-1">
          <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-2">Min Bedrooms</Text>
          <SegmentedControl
            segments={BEDROOM_SEGMENTS}
            value={bedroomsCount === null ? '' : String(bedroomsCount)}
            onChange={(value) => setBedroomsCount(bedroomsCount === Number(value) ? null : Number(value))}
            size="sm"
            accessibilityLabel="Minimum bedrooms"
          />
        </View>
        <View className="flex-1">
          <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-2">Min Bathrooms</Text>
          <SegmentedControl
            segments={BATHROOM_SEGMENTS}
            value={bathroomsCount === null ? '' : String(bathroomsCount)}
            onChange={(value) => setBathroomsCount(bathroomsCount === Number(value) ? null : Number(value))}
            size="sm"
            accessibilityLabel="Minimum bathrooms"
          />
        </View>
      </View>

      {/* Furnished Status */}
      <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-2.5">Furnished Status</Text>
      <FilterChips
        options={FURNISHED_OPTIONS}
        value={furnishedStatus}
        onChange={setFurnishedStatus}
        size="sm"
        accessibilityLabel="Furnished status"
        className="mb-5"
      />

      {/* Features / Amenities checklist */}
      <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-2.5">Features & Perks</Text>
      <View className="flex-row flex-wrap gap-2.5 mb-5">
        {([
          { label: 'Bills included', icon: 'flash-outline', value: filterBillsIncluded, setter: setFilterBillsIncluded },
          { label: 'Internet included', icon: 'wifi-outline', value: filterInternetIncluded, setter: setFilterInternetIncluded },
          { label: 'Parking available', icon: 'car-outline', value: filterParkingAvailable, setter: setFilterParkingAvailable },
        ] as const).map((perk, i) => (
          <Chip
            key={i}
            label={perk.label}
            icon={perk.icon}
            size="sm"
            selected={perk.value}
            onPress={() => perk.setter(!perk.value)}
            accessibilityRole="checkbox"
          />
        ))}
      </View>

      {/* Lifestyle Matches Preferences checkboxes */}
      <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-2.5">Lifestyle Match</Text>
      <View className="flex-row flex-wrap gap-2 mb-5">
        {([
          // Only what `SearchHousingRequest` can filter on. "Women preferred",
          // "remote worker friendly", "quiet" and "non-smoking" have no field
          // anywhere, and parking has its own toggle above.
          { label: 'Student friendly', icon: 'school-outline', val: 'Student Friendly' },
          { label: 'Family friendly', icon: 'happy-outline', val: 'Family Friendly' },
          { label: 'Shared living', icon: 'home-outline', val: 'Shared Living' },
          { label: 'Pet friendly', icon: 'paw-outline', val: 'Pet Friendly' },
        ] as const).map((pref) => {
          const active = !!selectedLifestyleMatches[pref.val];
          return (
            <Chip
              key={pref.val}
              label={pref.label}
              icon={pref.icon}
              size="sm"
              selected={active}
              onPress={() => setSelectedLifestyleMatches({
                ...selectedLifestyleMatches,
                [pref.val]: !active
              })}
              accessibilityRole="checkbox"
            />
          );
        })}
      </View>

      {/* Verified Host toggle */}
      <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-2.5">Trust Level</Text>
      <ChoiceCard
        multiple
        title="Show only verified hosts"
        selected={filterVerifiedHost}
        onPress={() => setFilterVerifiedHost(!filterVerifiedHost)}
        className="mb-6"
      />
    </ScrollView>
  );
}
