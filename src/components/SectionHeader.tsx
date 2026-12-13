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
        <TouchableOpacity
          onPress={onSeeAll}
          accessibilityRole="button"
          accessibilityLabel={`${seeAllLabel}, ${title}`}
          className="flex-row items-center"
        >
          {/* An "open" link is neutral with ListRow's faint chevron (VI-005, Wave 3h). It was
              amber on every rail of Home. */}
          <Text className="text-sm text-content-secondary font-medium">{seeAllLabel}</Text>
          <Icon name="chevron-forward" size="xs" tone="faint" style={{ marginLeft: 4 }} />
        </TouchableOpacity>
      )}
    </Gutter>
  );
}
