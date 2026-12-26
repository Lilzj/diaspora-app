import React from 'react';
import { Pressable, Text, ActivityIndicator, StyleSheet, View } from 'react-native';
import { tv, type VariantProps } from 'tailwind-variants';
import { fixedColours, useSchemeColours } from '@/design-system';
import { Icon, type IconName } from './Icon';

/**
 * The application's call-to-action primitive.
 *
 * Every action that looks like a button is this. The visual audit counted 214
 * hand-rolled filled touchables beside 148 of these (VI-022). Between them
 * they had five ways to present a primary action, three disabled treatments
 * (VI-068), and labels from 10.5 px uppercase to 16 px sentence case.
 *
 * What is decided here, once:
 *
 * - **The label on amber is near-black** (`text-on-primary`, 8.14:1). White was
 *   2.32:1 (OD-1, VI-004).
 * - **One disabled treatment** for every variant: a muted fill and a quiet
 *   label that still reads (about 4:1 in both schemes). The old pale grey with a
 *   faint label was 2.04:1 and nearly vanished (VI-008).
 * - **One label language:** sentence case, semibold. The dense uppercase
 *   `compact` label is gone. A small action is `size="sm"`, and an action that
 *   should not fill its row is `fullWidth={false}`.
 * - **A text action is brand text** (`text-content-link`), never amber, which
 *   is 2.32:1 as a word (VI-005).
 *
 * Layout goes in `className` (`flex-1`, `mt-4`), not `style`; see
 * `button-row-width.test.ts`.
 */

const button = tv({
  base: 'items-center justify-center rounded-full flex-row',
  variants: {
    variant: {
      primary: 'bg-primary-500 active:bg-primary-600',
      outline: 'bg-transparent border-[1.5px] border-line active:bg-surface-muted',
      ghost: 'bg-transparent active:bg-surface-muted',
      danger: 'bg-error-solid active:opacity-90',
      neutral: 'bg-surface-muted active:bg-subtle',
    },
    size: {
      sm: 'h-10 px-4',
      default: 'h-12 px-6',
      lg: 'h-14 px-8',
    },
    fullWidth: {
      true: 'w-full',
    },
    // `h-auto` takes out the fixed height of the size, which becomes the least
    // height instead: one line looks as it always did, and a second one fits.
    wrapLabel: {
      true: 'h-auto py-2',
    },
    disabled: {
      true: '',
    },
  },
  compoundVariants: [
    { variant: ['primary', 'danger', 'neutral'], disabled: true, className: 'bg-subtle' },
    { variant: 'outline', disabled: true, className: 'border-subtle' },
    { size: 'sm', wrapLabel: true, className: 'min-h-10' },
    { size: 'default', wrapLabel: true, className: 'min-h-12' },
    { size: 'lg', wrapLabel: true, className: 'min-h-14' },
  ],
  defaultVariants: {
    variant: 'primary',
    size: 'default',
    // Every existing call site relied on the button filling its container, so
    // that stays the default and inline callers opt out.
    fullWidth: true,
  },
});

const text = tv({
  base: 'font-semibold',
  variants: {
    variant: {
      primary: 'text-on-primary',
      outline: 'text-content-primary',
      ghost: 'text-content-link',
      danger: 'text-white',
      neutral: 'text-content-primary',
    },
    size: {
      sm: 'text-sm',
      default: 'text-base',
      lg: 'text-lg',
    },
    wrapLabel: {
      true: 'shrink text-center',
    },
    disabled: {
      true: 'text-content-muted',
    },
  },
  defaultVariants: {
    variant: 'primary',
    size: 'default',
  },
});

type ButtonVariants = VariantProps<typeof button>;
export type ButtonVariant = NonNullable<ButtonVariants['variant']>;

interface ButtonProps
  extends Omit<React.ComponentProps<typeof Pressable>, 'disabled' | 'children'>,
    ButtonVariants {
  label: string;
  isLoading?: boolean;
  /** Label shown while `isLoading`. Omit to show a spinner instead. */
  loadingLabel?: string;
  icon?: IconName;
  iconPosition?: 'leading' | 'trailing';
  accessibilityHint?: string;
  /**
   * Let a label that is too long go on to another line, and the button grow with
   * it, instead of ending it in "…". For an answer that has to be read in full.
   *
   * While it loads, the spinner then takes the label's place and keeps its room.
   * A row that wraps goes by this button's size, so it would otherwise rearrange
   * itself at the press.
   */
  wrapLabel?: boolean;
}

/** The label's colour, for the icon and the spinner beside it. */
function foregroundOf(
  colours: ReturnType<typeof useSchemeColours>,
  variant: ButtonVariant,
  isDisabled: boolean,
): string {
  if (isDisabled) return colours['content-muted'];
  switch (variant) {
    case 'primary':
      return colours['on-primary'];
    case 'ghost':
      return colours['content-link'];
    case 'danger':
      // The danger fill is the same in both schemes, and so is its label.
      return fixedColours.white;
    default:
      return colours['content-primary'];
  }
}

export function Button({
  label,
  variant,
  size,
  fullWidth,
  disabled,
  isLoading,
  loadingLabel,
  icon,
  iconPosition = 'leading',
  accessibilityHint,
  accessibilityLabel,
  wrapLabel,
  className,
  style,
  ...props
}: ButtonProps) {
  const colours = useSchemeColours();
  const isDisabled = Boolean(disabled || isLoading);
  const spins = Boolean(isLoading && !loadingLabel);
  const foreground = foregroundOf(colours, variant ?? 'primary', isDisabled);
  const iconNode = icon ? <Icon name={icon} size={size === 'sm' ? 'xs' : 'sm'} color={foreground} /> : null;

  return (
    <Pressable
      className={button({ variant, size, fullWidth, wrapLabel, disabled: isDisabled, className })}
      disabled={isDisabled}
      // Without these a screen reader announces a bare view, and gives no
      // signal that tapping during submission will do nothing.
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: Boolean(isLoading) }}
      style={({ pressed }) => [
        pressed && !isDisabled && { opacity: 0.8 },
        typeof style === 'function' ? style({ pressed }) : style,
      ]}
      {...props}
    >
      {spins && !wrapLabel ? (
        <ActivityIndicator color={foreground} />
      ) : (
        <View className="flex-row items-center justify-center" style={[{ gap: 6 }, spins && { opacity: 0 }]}>
          {iconPosition === 'leading' ? iconNode : null}
          <Text
            className={text({ variant, size, wrapLabel, disabled: isDisabled })}
            style={{ includeFontPadding: false, textAlignVertical: 'center' }}
            numberOfLines={wrapLabel ? undefined : 1}
          >
            {isLoading && loadingLabel ? loadingLabel : label}
          </Text>
          {iconPosition === 'trailing' ? iconNode : null}
        </View>
      )}
      {spins && wrapLabel ? <ActivityIndicator color={foreground} style={StyleSheet.absoluteFill} /> : null}
    </Pressable>
  );
}
