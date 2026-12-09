import React from 'react';
import { View, Text } from 'react-native';
import { ContentType } from '@/types/creator';
import { Icon, type IconName, type IconTone } from '@/components/Icon';

interface ContentTypeChipProps {
  type: ContentType;
  size?: 'sm' | 'md';
}

/** `tone` is the icon's colour, the same role as the `text` class beside it. */
interface TypeMeta {
  icon: IconName;
  tone: IconTone;
  label: string;
  bg: string;
  text: string;
}

export const ContentTypeChip: React.FC<ContentTypeChipProps> = ({ type, size = 'md' }) => {
  const getTypeMeta = (): TypeMeta => {
    switch (type) {
      case 'Guide':
        return { icon: 'book-outline', tone: 'warning', label: 'Guide', bg: 'bg-surface-muted border-subtle', text: 'text-warning-default' };
      case 'Update':
        return { icon: 'megaphone-outline', tone: 'success', label: 'Update', bg: 'bg-surface-muted border-subtle', text: 'text-success-default' };
      case 'Provider':
        return { icon: 'location-outline', tone: 'info', label: 'Provider', bg: 'bg-surface-muted border-subtle', text: 'text-info-default' };
      case 'Marketplace':
        return { icon: 'bag-handle-outline', tone: 'warning', label: 'Marketplace', bg: 'bg-surface-muted border-subtle', text: 'text-warning-default' };
      case 'Housing':
        return { icon: 'home-outline', tone: 'success', label: 'Housing', bg: 'bg-surface-muted border-subtle', text: 'text-success-default' };
      case 'Job':
        return { icon: 'briefcase-outline', tone: 'info', label: 'Job', bg: 'bg-surface-muted border-subtle', text: 'text-info-default' };
      case 'Event':
        return { icon: 'calendar-outline', tone: 'info', label: 'Event', bg: 'bg-surface-muted border-subtle', text: 'text-info-default' };
      case 'Organization':
        return { icon: 'business-outline', tone: 'error', label: 'Organization', bg: 'bg-surface-muted border-subtle', text: 'text-error-default' };
      default:
        return { icon: 'create-outline', tone: 'secondary', label: type, bg: 'bg-surface-muted border-subtle', text: 'text-content-secondary' };
    }
  };

  const meta = getTypeMeta();
  const textSize = size === 'sm' ? 'text-[11px]' : 'text-[11px]';
  const padding = size === 'sm' ? 'px-1.5 py-0.5' : 'px-2 py-0.5';

  return (
    <View className={`flex-row items-center gap-1 border rounded-lg ${meta.bg} ${padding}`}>
      <Icon name={meta.icon} size="xs" tone={meta.tone} />
      <Text className={`${textSize} font-bold ${meta.text} uppercase tracking-wider`}>{meta.label}</Text>
    </View>
  );
};
