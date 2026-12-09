import React from 'react';
import { Pressable } from 'react-native';
import { tv, type VariantProps } from 'tailwind-variants';
import { useSchemeColours } from '@/design-system';
import { Icon, type IconName, type IconSize } from './Icon';

/**
 * A round control that is only an icon: a header action, a close or more
 * button, the floating "+".
 *
 * These were emoji stickers on Home, amber text in Community Life headers and
 * a solid amber circle on Events (VI-009, VI-031, VI-073). The label is
 * required, because the icon is the only thing on screen that says what it
 * does.
 *
 * `primary` is the amber fill with a near-black icon (OD-1). Keep it for the one
 * primary action on a screen, such as the floating "create" button. Header
 * actions are `ghost`.
 */

const iconButton = tv({
  base: 'items-center justify-center rounded-full',
  variants: {
    variant: {
      primary: 'bg-primary-500 active:bg-primary-600',
      neutral: 'bg-surface-muted active:bg-subtle',
      outline: 'bg-surface-card border border-line active:bg-surface-muted',
      ghost: 'bg-transparent active:bg-surface-muted',
    },
    size: {
      sm: 'w-8 h-8',
      md: 'w-10 h-10',
      lg: 'w-12 h-12',
      xl: 'w-14 h-14',
    },
    /** A toggle that is on wears the selected-chip treatment (OD-7), not amber. */
    selected: {
      true: 'bg-selection-chip border-selection-chip active:bg-selection-chip',
    },
    disabled: {
      true: '',
    },
  },
  compoundVariants: [{ variant: ['primary', 'neutral'], disabled: true, className: 'bg-subtle' }],
  defaultVariants: { variant: 'ghost', size: 'md' },
});

type IconButtonVariants = VariantProps<typeof iconButton>;
type IconButtonSize = NonNullable<IconButtonVariants['size']>;

/** The icon size each button size carries, and the touch slop that brings it to 44. */
const SIZING: Record<IconButtonSize, { icon: IconSize; slop: number }> = {
  sm: { icon: 'xs', slop: 6 },
  md: { icon: 'sm', slop: 2 },
  lg: { icon: 'md', slop: 0 },
  xl: { icon: 'md', slop: 0 },
};

interface IconButtonProps
  extends Omit<React.ComponentProps<typeof Pressable>, 'disabled' | 'children'>,
    IconButtonVariants {
  icon: IconName;
  /** What the button does, for a screen reader. Required: there is no visible word. */
  label: string;
  /** Marks a toggle that is on, such as reading mode. */
  selected?: boolean;
}

export function IconButton({
  icon,
  label,
  variant,
  size,
  disabled,
  selected,
  className,
  hitSlop,
  accessibilityHint,
  ...props
}: IconButtonProps) {
  const colours = useSchemeColours();
  const sizing = SIZING[size ?? 'md'];
  const tone = disabled
    ? colours['content-muted']
    : selected
      ? colours['on-selection-chip']
      : variant === 'primary'
        ? colours['on-primary']
        : colours['content-primary'];

  return (
    <Pressable
      className={iconButton({ variant, size, selected: Boolean(selected), disabled: Boolean(disabled), className })}
      disabled={disabled}
      hitSlop={hitSlop ?? sizing.slop}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: Boolean(disabled), selected }}
      {...props}
    >
      <Icon name={icon} size={sizing.icon} color={tone} />
    </Pressable>
  );
}
