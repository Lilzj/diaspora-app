import React from 'react';
import { TouchableOpacity, Text, View } from 'react-native';
import { PlatformLocation } from '@/store/location';
import { Icon } from './Icon';

interface LocationChipProps {
  location: PlatformLocation;
  onPress: () => void;
  variant?: 'header' | 'inline' | 'filled';
}

export function LocationChip({
  location,
  onPress,
  variant = 'filled',
}: LocationChipProps) {
  const isFilled = variant === 'filled';
  const isHeader = variant === 'header';

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      className={`flex-row items-center rounded-full px-4 py-2 border ${
        isFilled
          ? 'bg-surface-muted border-subtle'
          : isHeader
          ? 'bg-surface-card border-faint shadow-sm shadow-neutral-100/50'
          : 'bg-transparent border-subtle'
      }`}
    >
      <Text className="text-base mr-1.5">{location.flag}</Text>
      <View className="flex-row items-center">
        <Text className="text-xs font-bold text-content-primary">
          {location.neighborhood}
        </Text>
        <Text className="text-[11px] font-bold text-content-faint ml-1">
          · {location.cityName}
        </Text>
      </View>
      <Icon name="chevron-down" size="xs" tone="faint" style={{ marginLeft: 8, marginTop: 2 }} />
    </TouchableOpacity>
  );
}
