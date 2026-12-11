import React from 'react';
import { Pressable, View, type PressableProps, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { tv } from 'tailwind-variants';
import { shadow } from '@/design-system';

/**
 * The one card (VI-016, VI-028).
 *
 * The audit found 60-odd card components and 878 hand-drawn card boxes, with
 * corners of 16, 20, 21 and 24 px, an edge in one of two greys or none, and a
 * shadow or not, so two cards side by side from different modules looked
 * different. Every card now draws through this one:
 *
 * - `outlined` (the default): the card surface with a 1 px `line` edge, the
 *   `border.default` token. It is what a card on a page is.
 * - `elevated`: the raised surface with the card shadow and no edge, for a
 *   card that floats over other content (a map, a photo).
 * - `inset`: the muted surface with 12 px corners and no edge, for a panel
 *   inside a card, or a quiet block that is not a card of its own.
 *
 * Corners are 16 px (OD-4), the same as `ChoiceCard`, whose selected edge this
 * shares. `padding` is 16 px unless a card says otherwise; a row-like card can
 * set its own `px-`/`py-` in `className`.
 *
 * `className` places the card and lays out its children: margins, flex, width,
 * gaps, overflow and padding. It never draws a fill, an edge, corners or a
 * shadow (`cards.test.ts`). `style` is for computed sizes.
 *
 * A card with `onPress` is one `Pressable`, its style a plain value. A style
 * *function* on a `Pressable` lost its layout on the device (VI-090).
 */

const card = tv({
  base: 'rounded-lg',
  variants: {
    variant: {
      outlined: 'bg-surface-card border border-line',
      elevated: 'bg-surface-elevated',
      inset: 'bg-surface-muted rounded-md',
    },
    padding: {
      none: '',
      sm: 'p-3',
      md: 'p-4',
      lg: 'p-5',
      xl: 'p-6',
    },
    pressable: {
      true: '',
    },
  },
  compoundVariants: [
    { variant: ['outlined', 'elevated'], pressable: true, className: 'active:bg-surface-muted' },
    { variant: 'inset', pressable: true, className: 'active:bg-subtle' },
  ],
  defaultVariants: { variant: 'outlined', padding: 'md' },
});

export type CardVariant = 'outlined' | 'elevated' | 'inset';
export type CardPadding = 'none' | 'sm' | 'md' | 'lg' | 'xl';

export interface CardProps extends Omit<ViewProps, 'style'> {
  variant?: CardVariant;
  /** 12, 16 (the default), 20 or 24 px, or none for a card whose content is edge to edge. */
  padding?: CardPadding;
  /** Makes the whole card a button. */
  onPress?: PressableProps['onPress'];
  onLongPress?: PressableProps['onLongPress'];
  disabled?: boolean;
  /** Where the card sits and how it lays out its children. Never its fill, edge, corners or shadow. */
  className?: string;
  /** Computed sizes only. */
  style?: StyleProp<ViewStyle>;
  /** For a screen that measures the card, such as a coach mark pointing at it. */
  ref?: React.Ref<React.ComponentRef<typeof View>>;
  children?: React.ReactNode;
}

export function Card({
  variant = 'outlined',
  padding = 'md',
  onPress,
  onLongPress,
  disabled,
  className,
  style,
  ref,
  children,
  accessibilityRole,
  accessibilityState,
  ...rest
}: CardProps) {
  const pressable = Boolean(onPress || onLongPress);
  const classes = card({ variant, padding, pressable, className });
  const lift = variant === 'elevated' ? shadow.card : undefined;

  if (pressable) {
    return (
      <Pressable
        {...rest}
        ref={ref}
        accessibilityRole={accessibilityRole ?? 'button'}
        accessibilityState={{ ...accessibilityState, disabled: Boolean(disabled) }}
        onPress={onPress}
        onLongPress={onLongPress}
        disabled={disabled}
        className={classes}
        style={[lift, style]}
      >
        {children}
      </Pressable>
    );
  }

  return (
    <View
      {...rest}
      ref={ref}
      accessibilityRole={accessibilityRole}
      accessibilityState={accessibilityState}
      className={classes}
      style={[lift, style]}
    >
      {children}
    </View>
  );
}
