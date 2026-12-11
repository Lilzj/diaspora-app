import React from 'react';
import { Pressable, Text, View, type PressableProps } from 'react-native';
import { tv } from 'tailwind-variants';
import { Card } from '@/components/Card';
import { Icon, type IconName } from '@/components/Icon';

/**
 * The one list row, and the group that holds rows — visual audit, Wave 2j (VI-038; the roadmap's `ListRow`).
 *
 * My Profile drew one action, "open this section", in four colours: an "OPEN →"
 * in grey, teal, amber or muted on each of fifteen cards. Settings, the Wallet
 * and Analytics hubs, a community's pages and the Grow dashboard each drew
 * their menu rows their own way: a tile or a bare icon, a 12, 14 or 16 px
 * title, a chevron in one of three greys, a card per row or rows in a card.
 * Every menu row now draws through this one:
 *
 * - A neutral icon in a 40 px muted tile, or a `leading` node in its place (an
 *   avatar, a flag). No row has an accent colour of its own.
 * - The title is 16 px semibold; the subtitle 14 px muted, wrapped in full: a
 *   menu row that cut its own words would be worse than a taller one.
 * - On the right, a `value` (a setting's current answer), a `trailing` node (a
 *   `Toggle`, a `StatusPill`, a count) or both, then the chevron when the row
 *   opens something. The chevron is the faint grey in every row.
 * - `danger` turns the title and the icon red, for a row that deletes or
 *   leaves.
 *
 * A row with `onPress` is one `Pressable` with a plain style (the VI-090
 * lesson), one accessible element read as its title, subtitle and value. A row
 * without one is a `View`, so a `Toggle` in it stays reachable.
 *
 * `ListGroup` puts rows in one outlined card with hairlines between them, under
 * an optional eyebrow title. `className` on either places it; it never draws.
 */

const row = tv({
  base: 'flex-row items-center px-4 py-3 min-h-14',
  variants: {
    pressable: { true: 'active:bg-surface-muted' },
    disabled: { true: 'opacity-50' },
  },
});

export interface ListRowProps extends Omit<PressableProps, 'style' | 'children' | 'onPress' | 'disabled'> {
  title: string;
  /** Under the title, wrapped in full. */
  subtitle?: string;
  /** Drawn neutral in a 40 px muted tile. */
  icon?: IconName;
  /** In place of the icon: an avatar, a flag, a logo. */
  leading?: React.ReactNode;
  /** A setting's current answer, drawn muted before the chevron. */
  value?: string;
  /** A `Toggle`, a `StatusPill`, a count: drawn after the value. */
  trailing?: React.ReactNode;
  /** Shown when the row opens something; pass `false` for a row whose press does not navigate. */
  chevron?: boolean;
  variant?: 'default' | 'danger';
  onPress?: () => void;
  disabled?: boolean;
  /** Where the row sits. Never its fill, edge, corners, padding or type. */
  className?: string;
}

export function ListRow({
  title,
  subtitle,
  icon,
  leading,
  value,
  trailing,
  chevron,
  variant = 'default',
  onPress,
  disabled = false,
  className,
  accessibilityLabel,
  accessibilityRole,
  accessibilityState,
  ...rest
}: ListRowProps) {
  const pressable = Boolean(onPress);
  const danger = variant === 'danger';
  const showChevron = chevron ?? pressable;
  const classes = row({ pressable, disabled, className });

  const content = (
    <>
      {leading ??
        (icon ? (
          <View className="w-10 h-10 rounded-md bg-surface-muted items-center justify-center mr-3">
            <Icon name={icon} size="sm" tone={danger ? 'error' : 'secondary'} />
          </View>
        ) : null)}
      <View className="flex-1">
        <Text className={`text-base font-semibold ${danger ? 'text-error-default' : 'text-content-primary'}`}>{title}</Text>
        {subtitle ? <Text className="text-sm text-content-muted mt-0.5">{subtitle}</Text> : null}
      </View>
      {value ? (
        <Text className="text-sm text-content-muted ml-3" numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {trailing ? <View className="ml-3">{trailing}</View> : null}
      {showChevron ? <Icon name="chevron-forward" size="xs" tone="faint" style={{ marginLeft: 8 }} /> : null}
    </>
  );

  if (pressable) {
    return (
      <Pressable
        {...rest}
        onPress={onPress}
        disabled={disabled}
        accessibilityRole={accessibilityRole ?? 'button'}
        accessibilityLabel={accessibilityLabel ?? [title, subtitle, value].filter(Boolean).join('. ')}
        accessibilityState={{ ...accessibilityState, disabled }}
        className={classes}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View {...rest} accessibilityLabel={accessibilityLabel} accessibilityRole={accessibilityRole} className={classes}>
      {content}
    </View>
  );
}

export interface ListGroupProps {
  /** The eyebrow over the group. */
  title?: string;
  children: React.ReactNode;
  /** Where the group sits: margins. Never its card. */
  className?: string;
  testID?: string;
}

/** Rows in one outlined card, a hairline between each. */
export function ListGroup({ title, children, className, testID }: ListGroupProps) {
  const rows = React.Children.toArray(children).filter(React.isValidElement);

  return (
    <View className={className} testID={testID}>
      {title ? (
        <Text className="text-eyebrow font-bold uppercase text-content-muted px-1 mb-2" accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      <Card padding="none" className="overflow-hidden">
        {rows.map((child, index) => (
          <View key={child.key ?? index} className={index > 0 ? 'border-t border-subtle' : undefined}>
            {child}
          </View>
        ))}
      </Card>
    </View>
  );
}
