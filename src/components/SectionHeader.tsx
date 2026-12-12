import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Icon, type IconName } from './Icon';
import { Gutter } from '@/components/layout/gutter';

interface SectionHeaderProps {
  title: string;
  /** An icon name, not an emoji (Wave 2c, VI-010). */
  icon?: IconName;
  onSeeAll?: () => void;
  seeAllLabel?: string;
}

export function SectionHeader({ title, icon, onSeeAll, seeAllLabel = 'See all' }: SectionHeaderProps) {
  return (
    <Gutter className="flex-row items-center justify-between mb-3">
      <View className="flex-row items-center">
        {icon ? <Icon name={icon} size="sm" tone="secondary" style={{ marginRight: 8 }} /> : null}
        <Text className="text-lg font-semibold text-content-primary">{title}</Text>
      </View>
      {onSeeAll && (
        <TouchableOpacity onPress={onSeeAll}>
          <Text className="text-sm text-primary-500 font-medium">{seeAllLabel}</Text>
        </TouchableOpacity>
      )}
    </Gutter>
  );
}
