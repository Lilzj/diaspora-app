// Discover: the Marketplace tab's filters.
// Lifted out of `app/(tabs)/discover.tsx` (FSOLID-001), which composes it.

import React from 'react';
import { ScrollView, Text, View, TextInput } from 'react-native';
import { Chip, FilterChips, type FilterOption } from '@/components/Chip';
import type { ListingIntent, ListingCondition } from '@/types/marketplace';
import { amountInputText } from '@/lib/platform/discover-filters';
import type { MarketSheet } from '@/components/screens/discover/useMarketSheet';
import type { DiscoverSearch } from '@/components/screens/discover/useDiscoverSearch';

/**
 * The marketplace filter chips. Typed as their unions rather than cast at the
 * setter, so a listing kind the backend does not have fails to compile. Both
 * lists are deliberately partial: the four intents are the ones a member
 * filters by, out of the six the type carries.
 */
const MARKET_INTENTS: readonly ListingIntent[] = [
  'Selling',
  'Wanted',
  'Giving Away',
  'Exchange / Swap',
];

const MARKET_CONDITIONS: readonly ListingCondition[] = [
  'New',
  'Like New',
  'Very Good',
  'Good',
  'Fair',
];

const INTENT_OPTIONS: FilterOption<ListingIntent>[] = MARKET_INTENTS.map((intent) => ({
  value: intent,
  // The create form's word for it (16 Oct 2026).
  label: intent === 'Wanted' ? 'Buying request' : intent,
}));

const CONDITION_OPTIONS: FilterOption<ListingCondition>[] = MARKET_CONDITIONS.map((cond) => ({
  value: cond,
  label: cond,
}));

interface MarketplaceFiltersProps {
  marketSheet: MarketSheet;
  search: DiscoverSearch;
}

export function MarketplaceFilters({ marketSheet, search }: MarketplaceFiltersProps) {
  const {
    marketIntent, setMarketIntent, marketCondition, setMarketCondition, marketMinPrice,
    setMarketMinPrice, marketMaxPrice, setMarketMaxPrice, filterVerifiedSeller,
    setFilterVerifiedSeller, filterDeliveryAvailable, setFilterDeliveryAvailable, filterPickupOnly,
    setFilterPickupOnly,
  } = marketSheet;
  const { priceCurrency } = search;

  return (
    <ScrollView className="max-h-[350px]" showsVerticalScrollIndicator={false}>
      {/* Intent Selection */}
      <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-2.5">Listing Intent</Text>
      {/* The four kinds of listing the platform has. "Buying Request" and
          "Donation" were the same two types under other names. */}
      <FilterChips
        options={INTENT_OPTIONS}
        value={marketIntent || null}
        onChange={(intent) => setMarketIntent(intent === marketIntent ? '' : intent)}
        size="sm"
        accessibilityLabel="Listing intent"
        className="mb-5"
      />

      {/* Price range input. It names its currency, because the
          search only compares prices written in one. */}
      <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-2.5">
        {priceCurrency ? `Price Range (${priceCurrency})` : 'Price Range'}
      </Text>
      {priceCurrency ? (
        <View className="flex-row items-center gap-3 mb-5">
          <TextInput
            placeholder="Min Price"
            value={marketMinPrice}
            onChangeText={(text) => setMarketMinPrice(amountInputText(text))}
            keyboardType="numeric"
            accessibilityLabel={`Minimum price in ${priceCurrency}`}
            className="flex-1 bg-surface-background border border-subtle rounded-xl px-4 py-2 text-xs font-semibold text-content-primary"
          />
          <Text className="text-content-faint">-</Text>
          <TextInput
            placeholder="Max Price"
            value={marketMaxPrice}
            onChangeText={(text) => setMarketMaxPrice(amountInputText(text))}
            keyboardType="numeric"
            accessibilityLabel={`Maximum price in ${priceCurrency}`}
            className="flex-1 bg-surface-background border border-subtle rounded-xl px-4 py-2 text-xs font-semibold text-content-primary"
          />
        </View>
      ) : (
        <Text className="text-xs text-content-secondary mb-5">
          Prices can't be filtered here yet, because we don't know which currency this country's items are priced in.
        </Text>
      )}

      {/* Item Condition */}
      <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-2.5">Condition</Text>
      <FilterChips
        options={CONDITION_OPTIONS}
        value={marketCondition || null}
        onChange={(cond) => setMarketCondition(cond === marketCondition ? '' : cond)}
        size="sm"
        scroll={false}
        accessibilityLabel="Condition"
        className="mb-5"
      />

      {/* Delivery & Trust toggles */}
      <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-2.5">Delivery & Verification</Text>
      <View className="flex-row flex-wrap gap-2.5 mb-5">
        {([
          { label: 'Delivery Available', icon: 'cube-outline', value: filterDeliveryAvailable, setter: setFilterDeliveryAvailable },
          { label: 'Pickup Only', icon: 'storefront-outline', value: filterPickupOnly, setter: setFilterPickupOnly },
          { label: 'Verified Sellers Only', icon: 'shield-checkmark-outline', value: filterVerifiedSeller, setter: setFilterVerifiedSeller },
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
    </ScrollView>
  );
}
