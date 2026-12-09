import React, { memo } from 'react';
import { View, Text, TouchableOpacity, Share, Platform, Alert, type GestureResponderEvent } from 'react-native';
import { placeOf } from '@/lib/platform/listing-place';
import { router } from 'expo-router';
import { useSavedStore } from '@/store/saved';
import type { MarketplaceListing, MarketplaceListingCardResponse } from '@/types/marketplace';
import { asMarketplaceCardListing } from '@/lib/api/marketplace-listings-api';
import { CommunityTrustBadge } from './CommunityTrustBadge';
import { Icon } from './Icon';
// Remediation Wave E. A listing may now genuinely have no photograph — the swap
// composer never sends one and the development handler no longer substitutes a
// stock one — so the cover slot has to render the absence.
import { ListingPhoto } from './ListingPhoto';
import { listingPriceLine } from '@/lib/api/marketplace-wire';
import { fixedColours } from '@/design-system/tokens';

interface MarketplaceCardProps {
  /** A mapped listing, or the raw row a search sent — see `asMarketplaceCardListing`. */
  listing: MarketplaceListing | MarketplaceListingCardResponse;
  variant?: 'list' | 'featured' | 'grid';
}

// Memoised (FARCH-004, 27 Nov 2026): a card is drawn once per row of a long list,
// and a parent re-render that hands it the same props should not draw it again.
export const MarketplaceCard = memo(function MarketplaceCard({ listing: given, variant = 'list' }: MarketplaceCardProps) {
  const listing = asMarketplaceCardListing(given);
  const {
    id,
    title,
    price,
    negotiable,
    condition,
    intent,
    location,
    seller,
    coverImage,
    createdAt,
    deliveryAvailable,
    pickupOnly,
    swap
  } = listing;

  // `location.areaName` does not exist on the wire — `/marketplace/search`
  // sends `neighbourhood` (British spelling) — and `distanceKm` sits at the top
  // level of the row rather than inside `location`. Both reads were silently
  // empty, so every card said its place was blank and no card ever showed a
  // distance. `placeOf` reads every shape the three list routes send.
  const { label: placeLabel, distance: distanceText } = placeOf(listing as never);

  const { save, unsave, isSaved } = useSavedStore();
  const saved = isSaved(id);

  const handlePress = () => {
    router.push(`/marketplace/${id}`);
  };

  const handleSaveToggle = (e: GestureResponderEvent) => {
    e.stopPropagation();
    if (saved) {
      unsave(id);
    } else {
      save(id, 'Marketplace');
    }
  };

  const handleShare = (e: GestureResponderEvent) => {
    e.stopPropagation();
    const priceText = priceLine();
    Share.share({
      message: `Check out this listing on Diaspora: "${title}" - ${priceText} in ${placeLabel}! Proximity: ${formattedDistance()}`,
    }).catch((error: unknown) => {
      // A card has no alert of its own, so this is logged rather than shown. The
      // share sheet failing to open is otherwise a tap that does nothing.
      console.warn('[marketplace-card] the share sheet could not be opened', error);
    });
  };

  /** Where a price goes: what a swap wants back, or the price as the platform states it. */
  const priceLine = () => listingPriceLine(listing);

  const formattedDistance = () => {
    // `distanceKm` is at the **top level** of a `/marketplace/search` row, not
    // inside `location`, so this always returned ''. `placeOf` reads both.
    return distanceText;
  };

  const getIntentStyles = () => {
    switch (intent) {
      case 'Selling':
        return { bg: 'bg-surface-muted border border-subtle', text: 'text-warning-default', label: 'For Sale' };
      // One name for a buying request, whichever mapper produced it (16 Oct 2026).
      case 'Buying Request':
      case 'Wanted':
        return { bg: 'bg-surface-muted border border-subtle', text: 'text-info-default', label: 'Buying' };
      case 'Giving Away':
        return { bg: 'bg-surface-muted border border-subtle', text: 'text-success-default', label: 'Free' };
      case 'Exchange / Swap':
        return { bg: 'bg-surface-muted border border-subtle', text: 'text-info-default', label: 'Swap' };
      case 'Donation':
        return { bg: 'bg-surface-muted border border-subtle', text: 'text-success-default', label: 'Donation' };
      default:
        return { bg: 'bg-surface-muted border border-subtle', text: 'text-content-strong', label: intent };
    }
  };

  const intentStyle = getIntentStyles();

  // Grid variant layout
  if (variant === 'grid') {
    return (
      <TouchableOpacity
        onPress={handlePress}
        activeOpacity={0.9}
        className="w-[48%] bg-surface-card rounded-2xl overflow-hidden mb-4 border border-subtle"
        style={{
          shadowColor: fixedColours.black,
          shadowOffset: { width: 0, height: 1 },
          shadowOpacity: 0.04,
          shadowRadius: 4,
          elevation: 1,
        }}
      >
        <View className="relative">
          <ListingPhoto uri={coverImage} style={{ width: '100%', height: 120 }} />
          {/* Cover float badges */}
          <View className="absolute top-2 left-2 right-2 flex-row justify-between items-center">
            <View className={`${intentStyle.bg} px-1.5 py-0.5 rounded`}>
              <Text className={`text-[11px] font-bold uppercase ${intentStyle.text}`}>{intentStyle.label}</Text>
            </View>
            <TouchableOpacity
              onPress={handleSaveToggle}
              accessibilityRole="button"
              accessibilityLabel={saved ? 'Remove from saved' : 'Save this item'}
              className="w-6 h-6 rounded-full bg-surface-card/90 backdrop-blur items-center justify-center border border-faint"
            >
              <Icon name={saved ? 'heart' : 'heart-outline'} size="xs" tone="primary" />
            </TouchableOpacity>
          </View>
        </View>

        <View className="p-2.5">
          <Text className="text-xs text-content-faint font-bold uppercase tracking-wide mb-0.5">
            {condition} · {placeLabel}
          </Text>

          <Text className="text-sm font-bold text-content-primary leading-tight mb-1 h-8" numberOfLines={2}>
            {title}
          </Text>

          <View className="flex-row items-center justify-between mb-1.5">
            <Text className="text-sm text-content-muted font-bold">{formattedDistance() || 'Nearby'}</Text>
            <Text className="text-sm font-bold text-primary-500" numberOfLines={1}>
              {priceLine()}
            </Text>
          </View>

          <View className="border-t border-faint pt-1.5">
            <CommunityTrustBadge profile={seller} limit={1} />
          </View>
        </View>
      </TouchableOpacity>
    );
  }

  // Featured variant layout
  if (variant === 'featured') {
    return (
      <TouchableOpacity
        onPress={handlePress}
        activeOpacity={0.9}
        className="w-[260px] bg-surface-card rounded-2xl overflow-hidden mr-4 border border-subtle"
        style={{
          shadowColor: fixedColours.black,
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.06,
          shadowRadius: 6,
          elevation: 2,
        }}
      >
        <View className="relative">
          <ListingPhoto uri={coverImage} style={{ width: '100%', height: 130 }} />
          <View className="absolute top-2 left-2 right-2 flex-row justify-between items-center">
            <View className={`${intentStyle.bg} px-2 py-0.5 rounded`}>
              <Text className={`text-[11px] font-bold uppercase ${intentStyle.text}`}>{intentStyle.label}</Text>
            </View>
            <TouchableOpacity
              onPress={handleSaveToggle}
              accessibilityRole="button"
              accessibilityLabel={saved ? 'Remove from saved' : 'Save this item'}
              className="w-7 h-7 rounded-full bg-surface-card/90 backdrop-blur items-center justify-center border border-faint"
            >
              <Icon name={saved ? 'heart' : 'heart-outline'} size="xs" tone="primary" />
            </TouchableOpacity>
          </View>
        </View>

        <View className="p-3">
          <View className="flex-row items-center gap-1 mb-1">
            <Icon name="location-outline" size="xs" tone="muted" />
            <Text className="text-xs text-content-muted font-bold uppercase flex-shrink">
              {placeLabel} {formattedDistance() ? `· ${formattedDistance()}` : ''}
            </Text>
          </View>

          <Text className="text-base font-bold text-content-primary leading-snug mb-2 h-9" numberOfLines={2}>
            {title}
          </Text>

          <View className="flex-row justify-between items-center border-t border-faint pt-2 flex-wrap gap-1">
            <Text className="text-base font-bold text-primary-500" numberOfLines={1}>
              {priceLine()}
              {!swap && negotiable && (price ?? 0) > 0 && <Text className="text-[11px] font-bold text-success-default"> (OBO)</Text>}
            </Text>
            <CommunityTrustBadge profile={seller} limit={1} />
          </View>
        </View>
      </TouchableOpacity>
    );
  }

  // Standard List variant layout
  return (
    <TouchableOpacity
      onPress={handlePress}
      activeOpacity={0.9}
      className="bg-surface-card rounded-2xl border border-subtle overflow-hidden mb-3.5 flex-row p-4 shadow-sm"
      style={{
        shadowColor: fixedColours.black,
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.04,
        shadowRadius: 2,
        elevation: 1,
      }}
    >
      <View className="relative">
        {/* The narrowest slot in the app. A label would wrap to three lines at
            115 px, so the icon carries it alone and the accessible name still
            says what is missing. */}
        <ListingPhoto
          uri={coverImage}
          style={{ width: 115, height: 115, borderRadius: 12 }}
          showLabel={false}
        />
        <View className="absolute top-1.5 left-1.5">
          <View className={`${intentStyle.bg} px-1.5 py-0.5 rounded`}>
            <Text className={`text-[11px] font-bold uppercase ${intentStyle.text}`}>{intentStyle.label}</Text>
          </View>
        </View>
      </View>

      <View className="flex-1 ml-4 justify-between py-0.5">
        <View>
          <View className="flex-row justify-between items-start gap-1">
            <Text className="text-xs text-content-faint font-bold uppercase tracking-wide">
              {condition} · {placeLabel}
            </Text>
            <TouchableOpacity
              onPress={handleSaveToggle}
              accessibilityRole="button"
              accessibilityLabel={saved ? 'Remove from saved' : 'Save this item'}
              className="p-0.5"
            >
              <Icon name={saved ? 'heart' : 'heart-outline'} size="xs" tone="primary" />
            </TouchableOpacity>
          </View>
          
          <Text className="text-lg font-bold text-content-primary leading-snug mb-1 mt-1" numberOfLines={2}>
            {title}
          </Text>
        </View>

        <View className="flex-row items-center justify-between border-t border-faint pt-3 flex-wrap gap-y-1">
          <View className="flex-row items-center gap-1.5">
            <Text className="text-lg font-bold text-primary-500" numberOfLines={1}>
              {priceLine()}
            </Text>
            {!swap && negotiable && (price ?? 0) > 0 && (
              <View className="bg-surface-muted px-1 py-0.2 rounded border border-success-default/30">
                <Text className="text-[11px] font-bold text-success-default uppercase">Nego</Text>
              </View>
            )}
            {formattedDistance() && (
              <Text className="text-sm text-content-muted font-bold">· {formattedDistance()}</Text>
            )}
          </View>

          <CommunityTrustBadge profile={seller} limit={1} />
        </View>
      </View>
    </TouchableOpacity>
  );
});
export default MarketplaceCard;
