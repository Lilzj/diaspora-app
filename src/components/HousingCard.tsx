import React, { memo } from 'react';
import { View, Text, TouchableOpacity, Share, Alert, Platform, type GestureResponderEvent } from 'react-native';
import { router } from 'expo-router';
import { useSavedStore } from '@/store/saved';
import type { HousingListing } from '@/types/housing';
import { asHousingCardListing, describeRent, type HousingCardWire } from '@/lib/platform/housing-cards';
import { placeOf } from '@/lib/platform/listing-place';
import { lifestyleBadge } from '@/lib/domain/housing-lifestyle';
import { Button } from './Button';
import { CommunityTrustBadge } from './CommunityTrustBadge';
import { Icon } from './Icon';
// Remediation Wave E. A listing may now genuinely have no photograph — the
// development handler no longer substitutes a stock one — so the cover slot has
// to render the absence rather than an empty `<Image>`.
import { ListingPhoto } from './ListingPhoto';
import { fixedColours } from '@/design-system/tokens';

interface HousingCardProps {
  /** A mapped home, or the raw row a list route sent — see `asHousingCardListing`. */
  listing: HousingListing | HousingCardWire;
  variant?: 'list' | 'featured';
}

// Memoised (FARCH-004, 27 Nov 2026): a card is drawn once per row of a long list,
// and a parent re-render that hands it the same props should not draw it again.
export const HousingCard = memo(function HousingCard({ listing: given, variant = 'list' }: HousingCardProps) {
  const listing = asHousingCardListing(given);
  const { id, title, listingType, propertyType, bedrooms, bathrooms, furnished, host, availabilityDate, coverImage, lifestyleMatches } = listing;
  const { save, unsave, isSaved } = useSavedStore();
  const saved = isSaved(id);

  const handlePress = () => {
    router.push(`/housing/${id}`);
  };

  const handleSaveToggle = (e: GestureResponderEvent) => {
    e.stopPropagation();
    if (saved) {
      unsave(id);
    } else {
      save(id, 'Housing');
    }
  };

  const handleShare = (e: GestureResponderEvent) => {
    e.stopPropagation();
    Share.share({
      message: `Check out this housing option on Diaspora: "${title}" in ${placeLabel}! Rent: ${rentText()}.`,
    }).catch((error: unknown) => {
      // A card has no alert of its own, so this is logged rather than shown. The
      // share sheet failing to open is otherwise a tap that does nothing.
      console.warn('[housing-card] the share sheet could not be opened', error);
    });
  };

  // An undisclosed rent is "Price on request", never a symbol followed by nothing.
  const rentText = () => describeRent(listing);

  // `location` is `undefined` on rows from `/housing/search`, and reading
  // `location.distanceKm` through it threw during render. `placeOf` owns every
  // shape the three list routes send; see `lib/listing-place.ts`.
  const { label: placeLabel, distance: formattedDistance } = placeOf(listing as never);

  // Render a clean badge for lifestyle matching (limit to 2 key ones for listing card view)
  const renderCardBadges = () => {
    return lifestyleMatches.slice(0, 2).map((match, i) => {
      const { label: text, icon } = lifestyleBadge(match);
      return (
        <View key={i} className="bg-surface-background px-2 py-0.5 rounded border border-faint mr-1.5 flex-row items-center">
          {icon ? <Icon name={icon} size="xs" tone="muted" style={{ marginRight: 4 }} /> : null}
          <Text className="text-[11px] font-bold text-content-muted uppercase">{text}</Text>
        </View>
      );
    });
  };

  if (variant === 'featured') {
    return (
      <TouchableOpacity
        onPress={handlePress}
        activeOpacity={0.9}
        className="w-[280px] bg-surface-card rounded-2xl overflow-hidden mr-4 border border-subtle"
        style={{
          shadowColor: fixedColours.black,
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.08,
          shadowRadius: 8,
          elevation: 3,
        }}
      >
        <View className="relative">
          <ListingPhoto uri={coverImage} style={{ width: '100%', height: 140 }} />
          {/* Top Row: Save heart & category */}
          <View className="absolute top-2 left-2 right-2 flex-row justify-between items-center">
            <View className="bg-surface-card/90 backdrop-blur px-2 py-0.5 rounded border border-faint">
              <Text className="text-[11px] font-bold text-content-strong uppercase">{listingType} · {propertyType}</Text>
            </View>
            <TouchableOpacity
              onPress={handleSaveToggle}
              accessibilityRole="button"
              accessibilityLabel={saved ? 'Remove from saved' : 'Save this home'}
              className="w-8 h-8 rounded-full bg-surface-card/90 backdrop-blur items-center justify-center border border-faint"
            >
              <Icon name={saved ? 'heart' : 'heart-outline'} size="xs" tone="primary" />
            </TouchableOpacity>
          </View>
        </View>

        <View className="p-3">
          <Text className="text-base font-bold text-content-primary leading-snug mb-1" numberOfLines={2}>
            {title}
          </Text>

          <View className="flex-row items-center gap-1 mb-2">
            <Icon name="location-outline" size="xs" tone="muted" />
            <Text className="text-xs text-content-muted font-bold flex-shrink">
              {placeLabel} {formattedDistance ? `· ${formattedDistance}` : ''}
            </Text>
          </View>

          <View className="flex-row items-center gap-2 mb-3">
            <View className="flex-row items-center gap-1">
              <Icon name="bed-outline" size="xs" tone="muted" />
              <Text className="text-xs font-semibold text-content-muted">{bedrooms} Bed</Text>
            </View>
            <View className="flex-row items-center gap-1">
              <Icon name="water-outline" size="xs" tone="muted" />
              <Text className="text-xs font-semibold text-content-muted">{bathrooms} Bath</Text>
            </View>
            <View className="flex-row items-center gap-1">
              <Icon name="home-outline" size="xs" tone="muted" />
              <Text className="text-xs font-semibold text-content-muted">{furnished}</Text>
            </View>
          </View>

          <View className="flex-row justify-between items-center border-t border-faint pt-2">
            <Text className="text-base font-bold text-primary-500">{rentText()}</Text>
            <Text className="text-[11px] text-content-faint font-bold uppercase">{availabilityDate}</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  }

  // Standard List View Layout
  return (
    <TouchableOpacity
      onPress={handlePress}
      activeOpacity={0.9}
      className="bg-surface-card rounded-3xl border border-subtle overflow-hidden mb-4 shadow-sm"
      style={{
        shadowColor: fixedColours.black,
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 1,
      }}
    >
      <View className="relative">
        <ListingPhoto uri={coverImage} style={{ width: '100%', height: 160 }} />
        {/* Floating elements on cover */}
        <View className="absolute top-3 left-3 right-3 flex-row justify-between items-center">
          <View className="flex-row gap-1.5">
            <View className="bg-black/50 px-2.5 py-0.5 rounded">
              <Text className="text-[11px] font-bold text-white uppercase">{listingType}</Text>
            </View>
            <View className="bg-black/50 px-2.5 py-0.5 rounded border border-white/10">
              <Text className="text-[11px] font-bold text-white uppercase">{propertyType}</Text>
            </View>
          </View>

          <TouchableOpacity
            onPress={handleSaveToggle}
            accessibilityRole="button"
            accessibilityLabel={saved ? 'Remove from saved' : 'Save this home'}
            className="p-1.5 active:scale-95"
          >
            {/* White over the photograph, whatever the scheme. */}
            <Icon name={saved ? 'heart' : 'heart-outline'} size="sm" color={fixedColours.white} />
          </TouchableOpacity>
        </View>

      </View>

      <View className="p-5">
        {/* Title & Availability Status */}
        <View className="flex-row justify-between items-start mb-3.5 gap-2">
          <Text className="text-lg font-bold text-content-primary leading-snug flex-1" numberOfLines={2}>
            {title}
          </Text>
          {availabilityDate === 'Available Now' && (
            <View className="bg-surface-muted border border-subtle px-2 py-0.5 rounded">
              <Text className="text-[11px] font-bold text-success-default uppercase">● Available Now</Text>
            </View>
          )}
        </View>

        {/* Location & Host verification */}
        <View className="flex-row items-center justify-between mb-3.5">
          <View className="flex-row items-center gap-1 flex-shrink">
            <Icon name="location-outline" size="xs" tone="muted" />
            <Text className="text-sm text-content-muted font-semibold flex-shrink">
              {placeLabel} {formattedDistance ? `· ${formattedDistance}` : ''}
            </Text>
          </View>

          {/* `providerVerified` was the literal `true`, so every home — including
              one whose landlord nobody has verified — wore a "Verified Provider"
              badge. It showed on the first real card on 15 Sep 2026. Only what the
              platform says about the host is passed now. */}
          <CommunityTrustBadge
            profile={{
              isVerified: host.isVerified,
              reputationLevel: host.reputationLevel,
              yearsOnPlatform: host.yearsOnPlatform,
              responseTime: host.responseTime,
            }}
            limit={1}
          />
        </View>

        {/* Property meta layout (Beds, Baths, Furnished, Lifestyle match highlights) */}
        <View className="flex-row items-center justify-between border-t border-faint pt-3.5 mb-4">
          <View className="flex-row items-center gap-3">
            <View className="flex-row items-center gap-1">
              <Icon name="bed-outline" size="xs" tone="muted" />
              <Text className="text-sm text-content-muted font-semibold">{bedrooms} Bed</Text>
            </View>
            <View className="flex-row items-center gap-1">
              <Icon name="water-outline" size="xs" tone="muted" />
              <Text className="text-sm text-content-muted font-semibold">{bathrooms} Bath</Text>
            </View>
            <View className="flex-row items-center gap-1">
              <Icon name="home-outline" size="xs" tone="muted" />
              <Text className="text-sm text-content-muted font-semibold">{furnished}</Text>
            </View>
          </View>

          {/* Lifestyle tags highlights */}
          <View className="flex-row">
            {renderCardBadges()}
          </View>
        </View>

        {/* Bottom pricing row & actions */}
        <View className="flex-row items-center justify-between border-t border-faint pt-4">
          <View>
            <Text className="text-xs text-content-faint font-bold uppercase tracking-wider">Rent</Text>
            <Text className="text-xl font-bold text-primary-500 mt-0.5">
              {rentText()}
              {listing.billsIncluded && <Text className="text-[11px] font-bold text-success-default lowercase"> (inc. bills)</Text>}
            </Text>
          </View>

          <View className="flex-row gap-2">
            <TouchableOpacity
              onPress={handleShare}
              accessibilityRole="button"
              accessibilityLabel="Share this home"
              className="w-10 h-10 bg-surface-background border border-subtle rounded-xl items-center justify-center active:bg-surface-muted"
            >
              <Icon name="share-outline" size="xs" tone="primary" />
            </TouchableOpacity>
            <Button label="View details" size="sm" fullWidth={false} onPress={handlePress} />
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
});
