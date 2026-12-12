import React from 'react';
import { Pressable, ScrollView, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { tv } from 'tailwind-variants';
import { useSchemeColours } from '@/design-system';
import { Icon, type IconName } from './Icon';
import { BleedScrollView } from './layout/gutter';

/**
 * A filter chip, and a row of them.
 *
 * Selection was drawn seven ways: an amber fill, an amber outline, an amber
 * tint, an inverse fill, a teal fill, a white pill on a grey track and an amber
 * circle. Up to four of these could appear on one screen (VI-019, VI-036). A
 * selected chip is now inverse, near-black in light mode and near-white in dark
 * (OD-7). A selected filter never wears the primary button's amber, so it does
 * not look like something to press.
 */

const chip = tv({
  base: 'flex-row items-center rounded-full border gap-1.5',
  variants: {
    selected: {
      true: 'bg-selection-chip border-selection-chip',
      false: 'bg-surface-card border-line active:bg-surface-muted',
    },
    size: {
      sm: 'h-8 px-3',
      md: 'h-10 px-4',
    },
    disabled: {
      true: 'opacity-50',
    },
  },
  defaultVariants: { selected: false, size: 'md' },
});

const chipLabel = tv({
  base: 'font-semibold',
  variants: {
    selected: {
      true: 'text-selection-on-chip',
      false: 'text-content-secondary',
    },
    size: {
      sm: 'text-xs',
      md: 'text-sm',
    },
  },
  defaultVariants: { selected: false, size: 'md' },
});

const CHIP_SLOP = {
  sm: { top: 8, bottom: 8 },
  md: { top: 4, bottom: 4 },
} as const;

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  /**
   * After the label: `chevron-down` on a chip that opens a picker rather than
   * switching a filter. Was a "▾" in the label before Wave 2c.
   */
  trailingIcon?: IconName;
  /** A count shown after the label, such as the number of results. */
  count?: number;
  size?: 'sm' | 'md';
  disabled?: boolean;
  /**
   * `radio` inside a single-choice row, `checkbox` where several may be on,
   * `tab` where the chips switch a view. Plain `button` otherwise.
   */
  accessibilityRole?: 'button' | 'radio' | 'checkbox' | 'tab';
  accessibilityLabel?: string;
  accessibilityHint?: string;
  className?: string;
  testID?: string;
}

export function Chip({
  label,
  selected = false,
  onPress,
  icon,
  trailingIcon,
  count,
  size = 'md',
  disabled = false,
  accessibilityRole = 'button',
  accessibilityLabel,
  accessibilityHint,
  className,
  testID,
}: ChipProps) {
  const colours = useSchemeColours();
  const tint = selected ? colours['on-selection-chip'] : colours['content-secondary'];
  const checkable = accessibilityRole === 'radio' || accessibilityRole === 'checkbox';

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      // 48 dp to touch, whatever the chip's drawn height (32 or 40 dp). Vertical
      // only: the chips in a row sit 8 dp apart, and sideways slop would overlap.
      hitSlop={CHIP_SLOP[size]}
      className={chip({ selected, size, disabled, className })}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel ?? (count === undefined ? label : `${label}, ${count}`)}
      accessibilityHint={accessibilityHint}
      accessibilityState={checkable ? { checked: selected, disabled } : { selected, disabled }}
      testID={testID}
    >
      {icon ? <Icon name={icon} size="xs" color={tint} /> : null}
      <Text className={chipLabel({ selected, size })} numberOfLines={1}>
        {label}
      </Text>
      {count !== undefined ? (
        <Text className={chipLabel({ selected, size, className: 'font-normal' })}>{count}</Text>
      ) : null}
      {trailingIcon ? <Icon name={trailingIcon} size="xs" color={tint} /> : null}
    </Pressable>
  );
}

export interface FilterOption<T extends string> {
  value: T;
  label: string;
  icon?: IconName;
  count?: number;
  testID?: string;
}

interface FilterChipsProps<T extends string> {
  options: readonly FilterOption<T>[];
  /** The selected value. `null` when nothing is chosen. */
  value: T | null;
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  /** Scrolls sideways by default; `false` wraps the chips onto more lines. */
  scroll?: boolean;
  /**
   * Runs a scrolling row to the window's edges, its first and last chip on the
   * gutter (`BleedScrollView`). Only for a row directly in a Gutter column:
   * gutters.test.ts flags a row there without it, and a row with it anywhere
   * else. Off by default, so a row in a card or a sheet keeps that one's insets.
   */
  bleed?: boolean;
  /** Names the group for a screen reader, such as "Filter by status". */
  accessibilityLabel?: string;
  /** Padding at both ends of the scrolling row, usually the screen gutter. */
  contentContainerStyle?: StyleProp<ViewStyle>;
  className?: string;
  testID?: string;
}

/** One choice from a row of chips. Each chip is a radio in a radio group. */
export function FilterChips<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
  scroll = true,
  bleed = false,
  accessibilityLabel,
  contentContainerStyle,
  className,
  testID,
}: FilterChipsProps<T>) {
  const chips = options.map((option) => (
    <Chip
      key={option.value}
      label={option.label}
      icon={option.icon}
      count={option.count}
      size={size}
      selected={option.value === value}
      onPress={() => onChange(option.value)}
      accessibilityRole="radio"
      testID={option.testID}
    />
  ));

  // One return with a branch per mode, so gutters.test.ts reads only the branch a
  // use takes: it read an early return's code after it too.
  return !scroll ? (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      className={`flex-row flex-wrap gap-2 ${className ?? ''}`}
      testID={testID}
    >
      {chips}
    </View>
  ) : bleed ? (
    <BleedScrollView
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      className={className}
      contentContainerStyle={[{ gap: 8 }, contentContainerStyle]}
      keyboardShouldPersistTaps="handled"
      testID={testID}
    >
      {chips}
    </BleedScrollView>
  ) : (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      className={className}
      contentContainerStyle={[{ gap: 8 }, contentContainerStyle]}
      keyboardShouldPersistTaps="handled"
      testID={testID}
    >
      {chips}
    </ScrollView>
  );
}
