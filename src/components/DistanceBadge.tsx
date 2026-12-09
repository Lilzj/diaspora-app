import React from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatDistance, getCommuteTimeEstimate } from '@/utils/geo';
import { palettes } from '@/design-system/tokens';
import { Icon, type IconTone } from './Icon';

interface DistanceBadgeProps {
  distanceKm?: number | null;
  showCommuteTime?: boolean;
  commuteMode?: 'walk' | 'drive' | 'transit';
  className?: string;
}

export function DistanceBadge({
  distanceKm,
  showCommuteTime = false,
  commuteMode = 'drive',
  className = '',
}: DistanceBadgeProps) {
  if (distanceKm === undefined || distanceKm === null || isNaN(distanceKm)) {
    return null;
  }

  const formattedDistance = formatDistance(distanceKm);
  const isClose = distanceKm < 1.0;
  const isVeryClose = distanceKm < 0.3;

  // The badge's colour goes on the Text, not the View: React Native does not
  // pass a text colour down from a View, so a colour class on the container
  // left the words in the platform default, black — invisible on a dark card
  // (visual audit VI-077). "Close" is primary text rather than the amber it
  // asked for: amber text fails contrast on light surfaces (VI-005), and which
  // colour means "close" waits on the brand rules for amber.
  // `icon` is the same role as `text`, so the pin takes the words' colour.
  const tone: { box: string; text: string; icon: IconTone } = isVeryClose
    ? { box: 'bg-surface-muted border-success-default/20', text: 'text-success-default', icon: 'success' }
    : isClose
      ? { box: 'bg-surface-muted border-subtle', text: 'text-content-primary', icon: 'primary' }
      : { box: 'bg-surface-background border-subtle', text: 'text-content-muted', icon: 'muted' };

  return (
    <View className={`flex-row items-center flex-wrap gap-1.5 ${className}`}>
      <View
        className={`flex-row items-center gap-1 px-2 py-0.5 rounded border ${tone.box}`}
      >
        <Icon name="location-outline" size="xs" tone={tone.icon} />
        <Text className={`text-[11px] font-bold tracking-wide uppercase ${tone.text}`}>
          {formattedDistance}
        </Text>
      </View>
      {showCommuteTime && distanceKm > 0 && (
        <View className="flex-row items-center bg-surface-background px-2 py-0.5 rounded border border-subtle">
          <Ionicons
            name={commuteMode === 'walk' ? 'walk' : commuteMode === 'transit' ? 'bus' : 'car'}
            size={10}
            color={palettes.neutral[500]}
          />
          <Text className="text-[11px] font-bold text-content-muted ml-1">
            {getCommuteTimeEstimate(distanceKm, commuteMode)}
          </Text>
        </View>
      )}
    </View>
  );
}
