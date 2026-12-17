// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Monetization layout primitives (Frontend Phase 6)
//
// Section headers, navigation rows and empty states, extracted because fifteen
// screens were each about to grow their own. Nothing here is monetization-
// specific in its styling — it is the existing Diaspora design language applied
// consistently, which is §24's requirement: monetization should feel premium
// without becoming a second design system.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Icon, type IconName } from '@/components/Icon';
import { ListRow } from '@/components/ListRow';
import { StatusPill, type StatusTone } from '@/components/StatusPill';
import { useTheme } from '@/design-system';
import { ListEmpty, type ListMessage } from '@/components/ListState';

export function MonetizationSection({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: { label: string; onPress: () => void };
  children: React.ReactNode;
}) {
  const { tokens } = useTheme();

  return (
    <View className="mb-7">
      <View className="flex-row items-end justify-between mb-2.5">
        <View className="flex-1 mr-3">
          <Text
            style={{ color: tokens.color.text.primary }}
            className="text-base font-bold tracking-tight"
            accessibilityRole="header"
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={{ color: tokens.color.text.secondary }}
              className="text-xs font-medium leading-relaxed mt-1"
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        {action ? (
          <TouchableOpacity
            onPress={action.onPress}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            className="flex-row items-center"
          >
            {/* A header's action in place is neutral; amber is the one primary action's (OD-2, Wave 3).
                Each opens something ("See all", "See plans", "All billing"), so it ends in
                ListRow's faint chevron as every open link does (VI-035). */}
            <Text style={{ color: tokens.color.text.secondary }} className="text-xs font-bold">
              {action.label}
            </Text>
            <Icon name="chevron-forward" size="xs" tone="faint" style={{ marginLeft: 4 }} />
          </TouchableOpacity>
        ) : null}
      </View>

      {children}
    </View>
  );
}

/**
 * A navigation row, drawn by `ListRow` (Wave 2j).
 *
 * `badge` carries a count, shown as the row's value; `marker` carries the
 * "simulated" flag for a destination with no backend behind it, so the
 * dashboard says which of its links lead somewhere real before somebody taps.
 * `markerTone` is the marker's tone when it marks something else, such as an
 * invoice's state. Its callers set rows in a card of their own, so the row
 * keeps the hairline under it unless it `isLast`.
 */
export function MonetizationRow({
  icon,
  label,
  hint,
  badge,
  marker,
  markerTone = 'warning',
  onPress,
  isLast = false,
}: {
  icon: string;
  label: string;
  hint?: string;
  badge?: string | number;
  marker?: string;
  markerTone?: StatusTone;
  onPress: () => void;
  isLast?: boolean;
}) {
  const count = badge != null ? `${badge}` : undefined;

  return (
    <View className={isLast ? undefined : 'border-b border-subtle'}>
      <ListRow
        icon={icon as IconName}
        title={label}
        subtitle={hint}
        value={count}
        trailing={marker ? <StatusPill tone={markerTone} label={marker} size="sm" accessible={false} /> : undefined}
        onPress={onPress}
        accessibilityLabel={[label, hint, count, marker].filter(Boolean).join('. ')}
      />
    </View>
  );
}

/**
 * An empty state with a way out of it.
 *
 * Always carries an action: an empty list with no next step is a dead end, and
 * every monetization list has an obvious thing somebody came here to do.
 */
export function MonetizationEmpty({
  icon,
  title,
  message,
  action,
}: {
  icon: string;
  title: string;
  message: string;
  action?: { label: string; onPress: () => void };
}) {
  // Drawn by the shared list state since 27 Nov 2026 (FARCH-007). It was a card of
  // its own; it has the look every other list has now.
  return <ListEmpty icon={icon as ListMessage['icon']} title={title} message={message} action={action} />;
}
