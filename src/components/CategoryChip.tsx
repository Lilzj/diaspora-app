import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Icon, type IconName } from './Icon';

interface CategoryChipProps {
  label: string;
  /** An icon name, not an emoji (Wave 2c, VI-010). */
  icon?: IconName;
  isSelected?: boolean;
  onPress?: () => void;
}

export function CategoryChip({ label, icon, isSelected, onPress }: CategoryChipProps) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      className={`flex-row items-center px-4 py-2 rounded-full mr-2 mb-2 ${
        isSelected ? 'bg-surface-inverse' : 'bg-surface-muted'
      }`}
    >
      {icon ? (
        <Icon name={icon} size="xs" tone={isSelected ? 'inverse' : 'secondary'} style={{ marginRight: 6 }} />
      ) : null}
      <Text
        className={`text-sm font-medium ${isSelected ? 'text-content-inverse' : 'text-content-secondary'}`}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

interface CategoryCircleProps {
  label: string;
  icon: IconName;
  onPress?: () => void;
}

export function CategoryCircle({ label, icon, onPress }: CategoryCircleProps) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7} className="items-center w-[72px] mr-3">
      <View className="w-16 h-16 rounded-full bg-surface-muted items-center justify-center mb-2">
        <Icon name={icon} size="md" tone="primary" />
      </View>
      <Text className="text-xs text-content-secondary text-center font-medium" numberOfLines={2}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}
