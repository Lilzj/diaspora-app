// List a home, step 7: the preview and the listing checklist.
// Lifted out of `app/housing/create.tsx` (FSOLID-001), which composes it.

import React from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import type { HousingCatalogue } from '@/components/screens/housing-create/useHousingCatalogue';
import type { ListingCheck } from '@/components/screens/housing-create/useListingCheck';
import type { HousingDetails } from '@/components/screens/housing-create/useHousingDetails';
import type { HousingLocation } from '@/components/screens/housing-create/useHousingLocation';
import type { HousingPricing } from '@/components/screens/housing-create/useHousingPricing';
import { palettes } from '@/design-system/tokens';
import { Card } from '@/components/Card';
import { countNoun } from '@/lib/domain/value-words';

interface ReviewStepProps {
  catalogue: HousingCatalogue;
  check: ListingCheck;
  details: HousingDetails;
  location: HousingLocation;
  pricing: HousingPricing;
}

export function ReviewStep({ catalogue, check, details, location, pricing }: ReviewStepProps) {
  const { listingType, propertyTypeName } = catalogue;
  const { aiLoading, checklist, runListingCheck } = check;
  const { title, bedrooms, bathrooms, furnished } = details;
  const { cityName } = location;
  const { rent, getCurrencySymbol } = pricing;

  return (
    <View className="pb-8">
      <Card variant="inset" className="mb-6">
        <View className="flex-row items-center justify-between mb-3">
          {/*
            Was "🤖 Smart AI Evaluator" with a button reading "Evaluate
            listing". No model was ever consulted and no evaluation was
            ever performed — see `runListingCheck` for what the three
            bullet points actually contained. The label now describes
            the thing the button does.
          */}
          <Text className="text-xs font-bold text-content-muted uppercase tracking-wider">Listing checklist</Text>
          <Button label="Check listing" size="sm" fullWidth={false} onPress={runListingCheck} />
        </View>

        {aiLoading && (
          <View className="flex-row items-center py-2">
            <ActivityIndicator size="small" color={palettes.primary[500]} className="mr-2" />
            <Text className="text-xs font-medium text-content-tertiary">Checking what you have filled in...</Text>
          </View>
        )}

        {checklist ? (
          <Card variant="inset" padding="sm">
            <Text className="text-xs font-medium text-content-secondary leading-relaxed mb-5">Checklist for this listing</Text>
            {checklist.map((line) => (
              <View key={line.text} className="flex-row items-start gap-1">
                <Icon name={line.icon} size="xs" tone={line.tone} />
                <Text className="flex-1 text-xs font-medium text-content-secondary leading-relaxed">{line.text}</Text>
              </View>
            ))}
            <Text className="text-xs font-medium text-content-secondary leading-relaxed mt-5">
              This is a check of what you have filled in on this screen. Diaspora does not estimate rents and cannot tell
              you what similar homes charge.
            </Text>
          </Card>
        ) : (
          <Text className="text-xs text-content-muted font-semibold italic leading-relaxed">
            Tap Check listing to see what is still missing before this can be published. Diaspora does not estimate rents.
          </Text>
        )}
      </Card>

      <Text className="text-xs font-bold text-content-muted uppercase tracking-widest mb-3">Housing Card Preview</Text>
      
      {/* Simulated Card design */}
      <Card padding="none" className="overflow-hidden mb-4">
        <View className="bg-surface-muted h-36 justify-center items-center">
          <Text className="text-xs font-semibold text-content-muted">Image cover placeholder</Text>
        </View>
        <View className="p-4">
          <View className="bg-surface-muted px-2 py-0.5 rounded-xs border border-subtle mb-2 self-start">
            <Text className="text-[11px] font-bold text-content-muted uppercase">{listingType} · {propertyTypeName ?? 'Property type not chosen'}</Text>
          </View>
          <Text className="text-base font-bold text-content-primary leading-snug">{title || 'Opportunity title'}</Text>
          <View className="flex-row items-center gap-1 mt-1">
            <Icon name="location-outline" size="xs" tone="muted" />
            <Text className="text-xs text-content-muted font-bold">{cityName || 'Town not chosen'}</Text>
          </View>

          <View className="flex-row items-center gap-3 border-t border-faint pt-2.5 mt-2.5 mb-2.5">
            <View className="flex-row items-center gap-1">
              <Icon name="bed-outline" size="xs" tone="muted" />
              <Text className="text-[11px] text-content-muted font-semibold">{bedrooms} {countNoun(Number(bedrooms), 'bed')}</Text>
            </View>
            <View className="flex-row items-center gap-1">
              <Icon name="water-outline" size="xs" tone="muted" />
              <Text className="text-[11px] text-content-muted font-semibold">{bathrooms} {countNoun(Number(bathrooms), 'bath')}</Text>
            </View>
            <View className="flex-row items-center gap-1">
              <Icon name="home-outline" size="xs" tone="muted" />
              <Text className="text-[11px] text-content-muted font-semibold">{furnished}</Text>
            </View>
          </View>

          <View className="flex-row justify-between items-center border-t border-faint pt-2.5">
            <Text className="text-sm font-bold text-content-primary">
              {getCurrencySymbol()}{rent || '0'}/mo
            </Text>
            <View className="bg-surface-background px-3 py-1 rounded-xs border border-subtle">
              <Text className="text-[11px] font-bold text-content-muted uppercase">PREVIEW</Text>
            </View>
          </View>
        </View>
      </Card>
    </View>
  );
}
