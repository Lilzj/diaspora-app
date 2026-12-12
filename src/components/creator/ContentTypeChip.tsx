import React from 'react';
import { View, Text } from 'react-native';
import { ContentType } from '@/types/creator';
import { Icon, type IconName } from '@/components/Icon';

interface ContentTypeChipProps {
  type: ContentType;
  size?: 'sm' | 'md';
}

interface TypeMeta {
  icon: IconName;
  label: string;
}

export const ContentTypeChip: React.FC<ContentTypeChipProps> = ({ type, size = 'md' }) => {
  const getTypeMeta = (): TypeMeta => {
    switch (type) {
      case 'Guide':
        return { icon: 'book-outline', label: 'Guide' };
      case 'Update':
        return { icon: 'megaphone-outline', label: 'Update' };
      case 'Provider':
        return { icon: 'location-outline', label: 'Provider' };
      case 'Marketplace':
        return { icon: 'bag-handle-outline', label: 'Marketplace' };
      case 'Housing':
        return { icon: 'home-outline', label: 'Housing' };
      case 'Job':
        return { icon: 'briefcase-outline', label: 'Job' };
      case 'Event':
        return { icon: 'calendar-outline', label: 'Event' };
      case 'Organization':
        return { icon: 'business-outline', label: 'Organization' };
      default:
        return { icon: 'create-outline', label: type };
    }
  };

  const meta = getTypeMeta();
  const textSize = size === 'sm' ? 'text-[11px]' : 'text-[11px]';
  const padding = size === 'sm' ? 'px-1.5 py-0.5' : 'px-2 py-0.5';

  // Neutral for every type: the icon and the word tell types apart. A status colour per type was decoration.
  return (
    <View className={`flex-row items-center gap-1 border rounded-full bg-surface-muted border-subtle ${padding}`}>
      <Icon name={meta.icon} size="xs" tone="secondary" />
      <Text className={`${textSize} font-bold text-content-secondary uppercase tracking-wider`}>{meta.label}</Text>
    </View>
  );
};
