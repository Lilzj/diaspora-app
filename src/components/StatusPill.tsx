import React from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { tv } from 'tailwind-variants';
import { Icon, type IconName, type IconTone } from '@/components/Icon';
import type { StatusTone } from '@/lib/domain/status-tone';

export type { StatusTone } from '@/lib/domain/status-tone';

/**
 * The one status pill — visual audit, Wave 2i (VI-064; the roadmap's `StatusPill`).
 *
 * The audit counted more than ten badge components and four tone maps: the same
 * state was green in one module and grey in another, the padding and corners
 * changed from badge to badge, and the fills were pastel surfaces. Every status
 * badge now draws through this one:
 *
 * - The fill is the muted surface in every tone. Colour stays in what is small,
 *   the words and the icon, which is the rule since the November UAT
 *   (`dark-mode-fills.test.ts`): a pastel fill is what stayed pale in dark mode.
 *   On the muted surface every tone's words read at 4.5:1 or more in both
 *   schemes (`status-pills.test.ts` measures it).
 * - The words are the 11 px uppercase micro-label (`text-eyebrow`), the one place
 *   the type scale allows 11 px. The source string stays in sentence case.
 * - `icon`, when the status has one, is drawn in the tone's colour.
 * - Two sizes: `md`, 24 px tall, and `sm`, 20 px, for a pill in a dense row.
 *
 * `STATUS_TEXT` and `STATUS_ICON_TONE` are the one tone map, for a status's words
 * or icon outside a pill. A pill is never pressable: a pressable pill is a chip.
 * Inside something that is already one element, such as a button that opens the
 * status's details, pass `accessible={false}` so it is not a second stop.
 *
 * `className` places the pill (margins, self-alignment). It never draws.
 */

/** The words' colour for each tone. */
export const STATUS_TEXT: Record<StatusTone, string> = {
  positive: 'text-success-default',
  pending: 'text-info-default',
  warning: 'text-warning-default',
  negative: 'text-error-default',
  neutral: 'text-content-secondary',
  brand: 'text-content-brand',
};

/** An icon's tone for each status tone. */
export const STATUS_ICON_TONE: Record<StatusTone, IconTone> = {
  positive: 'success',
  pending: 'info',
  warning: 'warning',
  negative: 'error',
  neutral: 'secondary',
  brand: 'brand',
};

const pill = tv({
  base: 'flex-row items-center self-start rounded-full bg-surface-muted',
  variants: {
    size: {
      sm: 'min-h-5 px-2',
      md: 'min-h-6 px-2.5 py-0.5',
    },
  },
  defaultVariants: { size: 'md' },
});

export interface StatusPillProps {
  /** Two or three words, in sentence case: the pill sets them in capitals. */
  label: string;
  tone?: StatusTone;
  /** Drawn in the tone's colour, before the words. */
  icon?: IconName;
  size?: 'sm' | 'md';
  /** What a screen reader says, when the words alone are not enough. */
  accessibilityLabel?: string;
  /** `false` inside something that is already one element. */
  accessible?: boolean;
  testID?: string;
  /** Where the pill sits: margins and self-alignment. Never its fill, edge, corners, padding or words. */
  className?: string;
  /** Computed placement only. */
  style?: StyleProp<ViewStyle>;
}

export function StatusPill({
  label,
  tone = 'neutral',
  icon,
  size = 'md',
  accessibilityLabel,
  accessible = true,
  testID,
  className,
  style,
}: StatusPillProps) {
  return (
    <View
      accessible={accessible}
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel ?? label}
      testID={testID}
      className={pill({ size, className })}
      style={style}
    >
      {icon ? <Icon name={icon} size="xs" tone={STATUS_ICON_TONE[tone]} style={{ marginRight: 4 }} /> : null}
      <Text className={`text-eyebrow font-bold uppercase ${STATUS_TEXT[tone]}`}>{label}</Text>
    </View>
  );
}
