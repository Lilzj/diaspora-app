import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Icon } from './Icon';
import { PlatformLocation, locationLabel } from '@/store/location';
import { Button } from './Button';
import { Card } from '@/components/Card';
import { Gutter } from '@/components/layout/gutter';

interface CurrentLocationBannerProps {
  location: PlatformLocation;
  travelMode: boolean;
  permissionStatus: 'granted' | 'denied' | 'undetermined';
  onActionPress: () => void;
}

export function CurrentLocationBanner({
  location,
  travelMode,
  permissionStatus,
  onActionPress,
}: CurrentLocationBannerProps) {
  if (travelMode) {
    return (
      <Gutter className="my-2">
        <Card variant="inset" className="flex-row items-center justify-between">
          <View className="flex-row items-center flex-1 pr-3">
            <Card variant="inset" padding="none" className="p-2 mr-3">
              <Icon name="airplane" size="xs" tone="warning" />
            </Card>
            <View className="flex-1">
              <Text className="text-xs font-bold text-warning-default uppercase tracking-wider">
                Travel Mode Enabled
              </Text>
              <Text className="text-xs font-bold text-warning-default mt-0.5 leading-snug">
                Showing resources near {locationLabel(location)}.
              </Text>
            </View>
          </View>
          <Button label="Change" variant="outline" size="sm" fullWidth={false} onPress={onActionPress} />
        </Card>
      </Gutter>
    );
  }

  if (permissionStatus === 'denied') {
    return (
      <Gutter className="my-2">
        <View className="bg-surface-muted/40 border border-subtle rounded-2xl p-4 flex-row items-center justify-between">
          <View className="flex-row items-center flex-1 pr-3">
            <Card variant="inset" padding="none" className="p-2 mr-3">
              <Icon name="location-outline" size="xs" tone="muted" />
            </Card>
            <View className="flex-1">
              <Text className="text-xs font-bold text-content-strong uppercase tracking-wider">
                GPS Access Disabled
              </Text>
              {/* ── Both strings were built inline ──────────────────────────
                  This read `{neighborhood}, {cityName}`, and with a
                  country-precision location — the state a member is in before
                  they have chosen a place or been located — both are empty. The
                  banner rendered the literal ", ." after "Using manual fallback:".

                  "Manual fallback" was also the wrong words for what is showing:
                  nobody entered it manually. It is the country of residence the
                  member gave at registration, which is why the sentence now names
                  it. ── */}
              <Text className="text-xs font-bold text-content-muted mt-0.5 leading-snug">
                {location.countryCode
                  ? `Showing results across ${locationLabel(location)}. Set a place for closer matches.`
                  : 'Set your location to see what is near you.'}
              </Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={onActionPress}
            className="bg-surface-inverse px-3.5 py-2 rounded-xl active:bg-surface-inverse"
          >
            <Text className="text-content-inverse font-bold text-[11px] uppercase">
              Enable
            </Text>
          </TouchableOpacity>
        </View>
      </Gutter>
    );
  }

  return null;
}
export default CurrentLocationBanner;
