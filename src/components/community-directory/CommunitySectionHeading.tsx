/**
 * A heading on a community's page, with an optional open link beside it ("See all",
 * "All figures"). Moved out of `app/community/[slug]/index.tsx`, which is over its
 * line budget, when the link took its chevron (VI-035).
 */
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useTheme } from '@/design-system';
import { Icon } from '@/components/Icon';

export function CommunitySectionHeading({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { tokens } = useTheme();

  return (
    <View className="flex-row items-center justify-between mb-2">
      <Text
        accessibilityRole="header"
        style={{ color: tokens.color.text.primary }}
        className="text-sm font-bold"
      >
        {title}
      </Text>
      {actionLabel && onAction ? (
        // An open link ("See all", "All figures"): neutral with ListRow's faint
        // chevron (VI-035). It was the link colour, which is for a word in a form.
        <TouchableOpacity
          accessible
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          onPress={onAction}
          className="flex-row items-center"
        >
          <Text style={{ color: tokens.color.text.secondary }} className="text-[11px] font-bold">
            {actionLabel}
          </Text>
          <Icon name="chevron-forward" size="xs" tone="faint" style={{ marginLeft: 4 }} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}
