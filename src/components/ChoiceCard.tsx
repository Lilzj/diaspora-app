import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { tv } from 'tailwind-variants';
import { Icon, type IconName } from './Icon';

/**
 * One option among several, drawn as a card: a listing type, a visibility, a
 * plan.
 *
 * A chosen option used to be a solid amber card or an amber-tinted, amber-
 * bordered one (VI-065). Now it keeps its neutral card, takes a strong border in
 * the selection colour, and shows a check in the selection-control colour, teal
 * (OD-3, OD-7). The border is always two pixels wide, so choosing an option does
 * not shift the layout.
 */

const card = tv({
  base: 'flex-row items-start rounded-lg border-2 bg-surface-card p-4 gap-3',
  variants: {
    selected: {
      true: 'border-selection-indicator',
      false: 'border-line active:bg-surface-muted',
    },
    disabled: {
      true: 'opacity-50',
    },
  },
  defaultVariants: { selected: false },
});

interface ChoiceCardProps {
  title: string;
  description?: string;
  icon?: IconName;
  /** In place of the icon: a flag, an avatar or a logo. */
  leading?: React.ReactNode;
  selected: boolean;
  onPress: () => void;
  /** Several may be chosen: a checkbox rather than a radio. */
  multiple?: boolean;
  disabled?: boolean;
  /** Extra content under the description, such as a price. */
  children?: React.ReactNode;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  className?: string;
  testID?: string;
}

export function ChoiceCard({
  title,
  description,
  icon,
  leading,
  selected,
  onPress,
  multiple = false,
  disabled = false,
  children,
  accessibilityLabel,
  accessibilityHint,
  className,
  testID,
}: ChoiceCardProps) {
  const mark: IconName = multiple
    ? selected
      ? 'checkbox'
      : 'square-outline'
    : selected
      ? 'radio-button-on'
      : 'radio-button-off';

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      className={card({ selected, disabled, className })}
      accessibilityRole={multiple ? 'checkbox' : 'radio'}
      accessibilityLabel={accessibilityLabel ?? (description ? `${title}. ${description}` : title)}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ checked: selected, disabled }}
      testID={testID}
    >
      {leading ??
        (icon ? (
          <View className="w-10 h-10 rounded-full bg-surface-muted items-center justify-center">
            <Icon name={icon} size="sm" tone="secondary" />
          </View>
        ) : null)}
      <View className="flex-1">
        <Text className="text-base font-semibold text-content-primary">{title}</Text>
        {description ? <Text className="text-sm text-content-tertiary mt-1">{description}</Text> : null}
        {children}
      </View>
      <Icon name={mark} size="sm" tone={selected ? 'selection-control' : 'muted'} />
    </Pressable>
  );
}
