import React from 'react';
import { Pressable, ScrollView, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { tv } from 'tailwind-variants';
import { Icon, type IconName } from './Icon';

/**
 * Top tabs: the views of one screen, such as Discover's Providers, Jobs and
 * Housing.
 *
 * The active tab is underlined in the selection colour and its label is the
 * strongest text (OD-7). The label is never amber, because amber as a word is
 * 2.32:1 (VI-005).
 */

const tab = tv({
  base: 'h-11 items-center justify-center border-b-2',
  variants: {
    selected: {
      true: 'border-selection-indicator',
      false: 'border-transparent active:bg-surface-muted',
    },
    fill: {
      true: 'flex-1 px-2',
      false: 'px-4',
    },
  },
  defaultVariants: { selected: false, fill: false },
});

const tabLabel = tv({
  base: 'text-sm',
  variants: {
    selected: {
      true: 'text-content-primary font-bold',
      false: 'text-content-muted font-semibold',
    },
  },
  defaultVariants: { selected: false },
});

export interface TabItem<T extends string> {
  value: T;
  label: string;
  /** Drawn before the label in the label's own colour. The label still says what the tab is. */
  icon?: IconName;
  /** A count after the label, such as unread items. */
  count?: number;
  testID?: string;
}

interface TabsProps<T extends string> {
  tabs: readonly TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  /**
   * `fill` shares the width between the tabs, for two to four short labels.
   * `scroll` lets a longer row scroll sideways.
   */
  layout?: 'fill' | 'scroll';
  /** Padding at both ends of a scrolling row, usually the screen's gutter. */
  contentContainerStyle?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  className?: string;
  testID?: string;
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  layout = 'fill',
  contentContainerStyle,
  accessibilityLabel,
  className,
  testID,
}: TabsProps<T>) {
  const fill = layout === 'fill';
  const items = tabs.map((item) => {
    const selected = item.value === value;
    const name = item.count === undefined ? item.label : `${item.label}, ${item.count}`;
    return (
      <Pressable
        key={item.value}
        onPress={() => onChange(item.value)}
        className={tab({ selected, fill })}
        accessibilityRole="tab"
        accessibilityLabel={name}
        accessibilityState={{ selected }}
        testID={item.testID}
      >
        <View className="flex-row items-center gap-1.5">
          {item.icon ? <Icon name={item.icon} size="xs" tone={selected ? 'primary' : 'muted'} /> : null}
          <Text className={tabLabel({ selected })} numberOfLines={1}>
            {item.count === undefined ? item.label : `${item.label} (${item.count})`}
          </Text>
        </View>
      </Pressable>
    );
  });

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      className={`border-b border-line ${className ?? ''}`}
      testID={testID}
    >
      {fill ? (
        <View className="flex-row">{items}</View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={contentContainerStyle}>
          {items}
        </ScrollView>
      )}
    </View>
  );
}
