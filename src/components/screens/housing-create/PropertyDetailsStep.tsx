// List a home, step 2: the property's details.
// Lifted out of `app/housing/create.tsx` (FSOLID-001), which composes it.

import React from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { Chip, FilterChips } from '@/components/Chip';
import { Input } from '@/components/Input';
import { SegmentedControl } from '@/components/SegmentedControl';
import type { HousingAmenity } from '@/lib/api/housing-listings-api';
import { LIFESTYLE_OPTIONS } from '@/components/screens/housing-create/form';
import type { HousingAmenities } from '@/components/screens/housing-create/useHousingAmenities';
import type { HousingCatalogue } from '@/components/screens/housing-create/useHousingCatalogue';
import type { HousingDetails } from '@/components/screens/housing-create/useHousingDetails';
import { palettes } from '@/design-system/tokens';
import { Card } from '@/components/Card';

const BEDROOM_SEGMENTS = ['1', '2', '3', '4+'].map((num) => ({ value: num, label: num }));
const BATHROOM_SEGMENTS = ['1', '2', '3+'].map((num) => ({ value: num, label: num }));

interface PropertyDetailsStepProps {
  amenities: HousingAmenities;
  catalogue: HousingCatalogue;
  details: HousingDetails;
}

export function PropertyDetailsStep({ amenities, catalogue, details }: PropertyDetailsStepProps) {
  const { amenityKeys, amenitiesUnavailable, amenityGroups, toggleAmenity } = amenities;
  const { furnishingOptions } = catalogue;
  const {
    setTitle, title, setSummary, summary, description, setDescription, bedrooms, setBedrooms,
    bathrooms, setBathrooms, furnished, setFurnished, houseRulesText, setHouseRulesText,
    selectedLifestyleMatches, setSelectedLifestyleMatches,
  } = details;

  return (
    <View className="pb-8">
      <Text className="text-sm text-content-muted mb-6 leading-relaxed">
        Provide high-quality descriptive titles, layout rooms info, and select community lifestyle matches.
      </Text>

      <Input
        label="Listing Title"
        placeholder="e.g. Spacious 2-Bed Flat Near City Centre"
        value={title}
        onChangeText={setTitle}
        className="mb-4"
      />

      {/* Required by the server, and genuinely distinct from the
          description below: `Summary` is required and `Description` is
          optional, so a search card can show the short form without
          loading the long one. */}
      <Input
        label="One-line summary"
        placeholder="e.g. Bright double room, 10 min walk to the station"
        value={summary}
        onChangeText={setSummary}
        maxLength={200}
        className="mb-4"
      />

      <Input
        label="Description"
        placeholder="Details about building security, transit access, interior decor, etc..."
        value={description}
        onChangeText={setDescription}
        multiline
        className="mb-4"
        rows={3}
      />

      {/* Rooms count selects */}
      <View className="flex-row gap-4 mb-4">
        <View className="flex-1">
          <Text className="text-xs font-bold text-content-secondary mb-2">Bedrooms</Text>
          <SegmentedControl
            segments={BEDROOM_SEGMENTS}
            value={bedrooms}
            onChange={setBedrooms}
            size="sm"
            accessibilityLabel="Bedrooms"
          />
        </View>

        <View className="flex-1">
          <Text className="text-xs font-bold text-content-secondary mb-2">Bathrooms</Text>
          <SegmentedControl
            segments={BATHROOM_SEGMENTS}
            value={bathrooms}
            onChange={setBathrooms}
            size="sm"
            accessibilityLabel="Bathrooms"
          />
        </View>
      </View>

      {/* Furnishing */}
      <Text className="text-xs font-bold text-content-secondary mb-2">Furnishing Status</Text>
      <FilterChips
        options={furnishingOptions.map((opt) => ({ value: opt.key, label: opt.label }))}
        value={furnished}
        onChange={setFurnished}
        size="sm"
        scroll={false}
        accessibilityLabel="Furnishing status"
        className="mb-6"
      />

      {/* Chosen from the catalogue, never typed — see `amenityKeys`. */}
      <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-2.5">
        Amenities
      </Text>

      {amenitiesUnavailable ? (
        <Card variant="inset" className="mb-5">
          <Text className="text-xs text-content-secondary leading-relaxed">
            Diaspora could not load the amenity list just now. You can post this
            property without amenities and add them later.
          </Text>
        </Card>
      ) : amenityGroups.length === 0 ? (
        <View className="py-4 mb-5">
          <ActivityIndicator size="small" color={palettes.primary[500]} />
        </View>
      ) : (
        <View className="mb-5">
          {amenityGroups.map((section: { group: string; items: HousingAmenity[] }) => (
            <View key={section.group} className="mb-4">
              <Text className="text-[11px] font-bold text-content-muted mb-2">
                {section.group}
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {section.items.map((amenity: HousingAmenity) => {
                  const selected = amenityKeys.includes(amenity.key);
                  return (
                    <Chip
                      key={amenity.key}
                      label={amenity.name}
                      size="sm"
                      selected={selected}
                      onPress={() => toggleAmenity(amenity.key)}
                      accessibilityRole="checkbox"
                    />
                  );
                })}
              </View>
            </View>
          ))}
        </View>
      )}

      <Input
        label="House Rules (comma-separated)"
        placeholder="e.g. Non-smoking home, Quiet hours after 10 PM, No pets allowed"
        value={houseRulesText}
        onChangeText={setHouseRulesText}
        className="mb-4"
      />

      {/* Lifestyle Match Badges Select checklist */}
      <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-3">Lifestyle Matches Preferences</Text>
      <View className="flex-row flex-wrap gap-2.5">
        {LIFESTYLE_OPTIONS.map((opt) => {
          const isSel = !!selectedLifestyleMatches[opt.value];
          return (
            <Chip
              key={opt.value}
              label={opt.label}
              icon={opt.icon}
              size="sm"
              selected={isSel}
              onPress={() => setSelectedLifestyleMatches({
                ...selectedLifestyleMatches,
                [opt.value]: !isSel
              })}
              accessibilityRole="checkbox"
            />
          );
        })}
      </View>
    </View>
  );
}
