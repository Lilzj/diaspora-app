import React from 'react';
import { View, Text } from 'react-native';
import { Icon, type IconName } from './Icon';

interface EmptyStateProps {
  /** An icon name, not an emoji (Wave 2c, VI-010). */
  icon?: IconName;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon = 'file-tray-outline', title, description, action }: EmptyStateProps) {
  return (
    <View className="flex-1 items-center justify-center px-8 py-16">
      {/* The icon restates the title, so it stays hidden from screen readers,
          which would otherwise read the same idea twice. */}
      <View className="mb-6">
        <Icon name={icon} size="xl" tone="muted" />
      </View>
      <Text className="text-xl font-bold text-content-primary text-center mb-2" accessibilityRole="header">
        {title}
      </Text>
      {description && (
        <Text className="text-base text-content-muted text-center mb-6 leading-relaxed">
          {description}
        </Text>
      )}
      {action}
    </View>
  );
}
