import React from 'react';
import type { IconName } from './Icon';
import { ListGroup, ListRow } from '@/components/ListRow';

/**
 * Settings' rows, drawn by the one `ListRow` (Wave 2j). The props stay so the
 * settings screens read as they did; the row and the group are `ListRow`'s and
 * `ListGroup`'s.
 */

interface SettingsItemProps {
  /** An icon name, not an emoji (Wave 2c, VI-010). */
  icon?: IconName;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  showChevron?: boolean;
  rightElement?: React.ReactNode;
  variant?: 'default' | 'danger';
}

export function SettingsItem({
  icon,
  title,
  subtitle,
  onPress,
  showChevron = true,
  rightElement,
  variant = 'default',
}: SettingsItemProps) {
  return (
    <ListRow
      icon={icon}
      title={title}
      subtitle={subtitle}
      onPress={onPress}
      trailing={rightElement}
      chevron={Boolean(onPress) && showChevron && !rightElement}
      variant={variant}
    />
  );
}

interface SettingsGroupProps {
  title?: string;
  children: React.ReactNode;
}

export function SettingsGroup({ title, children }: SettingsGroupProps) {
  return (
    <ListGroup title={title} className="mb-6">
      {children}
    </ListGroup>
  );
}
