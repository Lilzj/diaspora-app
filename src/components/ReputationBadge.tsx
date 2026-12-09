import React from 'react';
import { View, Text } from 'react-native';
import { Icon, type IconName } from './Icon';
import type { ReputationLevel } from '@/types/reputation';
import { REPUTATION_LEVEL_ICON_NAMES, REPUTATION_LEVEL_LABELS } from '@/types/reputation';

interface ReputationBadgeProps {
  level: ReputationLevel;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
}

/** For a level this build has no icon for. */
const UNKNOWN_LEVEL_ICON: IconName = 'ribbon-outline';

/**
 * `CommunityLegend` → `Community Legend`. The level ladder is the server's, and
 * a level added there reaches members before an app release names it: the
 * badge said nothing at all for one (FE-11).
 */
function readableLevel(level: string): string {
  return level.replace(/([a-z])([A-Z])/g, '$1 $2');
}

export function ReputationBadge({ level, size = 'sm', showLabel = true }: ReputationBadgeProps) {
  const icon = REPUTATION_LEVEL_ICON_NAMES[level] ?? UNKNOWN_LEVEL_ICON;
  const label = REPUTATION_LEVEL_LABELS[level] ?? readableLevel(String(level));

  const textSize = size === 'lg' ? 'text-sm' : size === 'md' ? 'text-xs' : 'text-[11px]';

  return (
    <View className="flex-row items-center">
      {/* Without its label, the icon is the only thing that names the level. */}
      <Icon name={icon} size="xs" tone="secondary" accessibilityLabel={showLabel ? undefined : label} />
      {showLabel && (
        <Text className={`${textSize} font-medium text-content-secondary ml-1`}>
          {label}
        </Text>
      )}
    </View>
  );
}
