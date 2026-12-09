import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { tv } from 'tailwind-variants';
import { useSchemeColours } from '@/design-system';
import { Icon, type IconName } from './Icon';

/**
 * Two to four mutually exclusive views of the same thing: Map, Both, List.
 *
 * The selected segment is a raised neutral pill on a muted track. It is never
 * amber (OD-2) and it has a border, so it still separates from the track in
 * dark mode, where the two fills are close.
 */

const segment = tv({
  base: 'flex-1 flex-row items-center justify-center rounded-full gap-1.5 border',
  variants: {
    selected: {
      true: 'bg-surface-elevated border-line',
      false: 'border-transparent active:bg-surface-card',
    },
    size: {
      sm: 'h-8 px-2',
      md: 'h-10 px-3',
    },
  },
  defaultVariants: { selected: false, size: 'md' },
});

const segmentLabel = tv({
  base: '',
  variants: {
    selected: {
      true: 'text-content-primary font-bold',
      false: 'text-content-tertiary font-semibold',
    },
    size: {
      sm: 'text-xs',
      md: 'text-sm',
    },
  },
  defaultVariants: { selected: false, size: 'md' },
});

export interface Segment<T extends string> {
  value: T;
  label: string;
  icon?: IconName;
  testID?: string;
}

interface SegmentedControlProps<T extends string> {
  segments: readonly Segment<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  disabled?: boolean;
  /** Names the control for a screen reader, such as "Show as". */
  accessibilityLabel?: string;
  className?: string;
  testID?: string;
}

export function SegmentedControl<T extends string>({
  segments,
  value,
  onChange,
  size = 'md',
  disabled = false,
  accessibilityLabel,
  className,
  testID,
}: SegmentedControlProps<T>) {
  const colours = useSchemeColours();

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      className={`flex-row rounded-full bg-surface-muted p-1 ${disabled ? 'opacity-50' : ''} ${className ?? ''}`}
      testID={testID}
    >
      {segments.map((item) => {
        const selected = item.value === value;
        return (
          <Pressable
            key={item.value}
            onPress={() => onChange(item.value)}
            disabled={disabled}
            className={segment({ selected, size })}
            accessibilityRole="tab"
            accessibilityLabel={item.label}
            accessibilityState={{ selected, disabled }}
            testID={item.testID}
          >
            {item.icon ? (
              <Icon
                name={item.icon}
                size="xs"
                color={selected ? colours['content-primary'] : colours['content-tertiary']}
              />
            ) : null}
            <Text className={segmentLabel({ selected, size })} numberOfLines={1}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
