import React from 'react';
import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

/**
 * Text on the token type scale (visual audit T1, Wave 1).
 *
 * The app's type was decided class by class: 21 sizes, 85 % of them 12.25 px or
 * smaller, and weight 900 the most common weight (VI-017). Each variant here is
 * one token style from `tokens.ts` (`text-heading-lg` and the rest are generated
 * from it), so a screen that uses this cannot drift off the scale.
 *
 * Every variant carries a tone, so the text has a colour of its own: colour set
 * on a parent View never reaches a Text in React Native, which is how labels
 * went black-on-dark (VI-077). `primary` is the default.
 *
 * Weight stops at bold except for `numeral-xl` / `numeral-lg`: balances and
 * stats, the one place the audit keeps 800 (T4). `type-scale.test.ts` allows
 * heavier weights in this file and nowhere else.
 */
const VARIANTS = {
  'display-xl': 'text-display-xl font-bold',
  'display-lg': 'text-display-lg font-bold',
  'numeral-xl': 'text-display-xl font-extrabold',
  'numeral-lg': 'text-display-lg font-extrabold',
  'heading-xl': 'text-heading-xl font-bold',
  'heading-lg': 'text-heading-lg font-semibold',
  'heading-md': 'text-heading-md font-semibold',
  'heading-sm': 'text-heading-sm font-semibold',
  'body-lg': 'text-body-lg',
  'body-md': 'text-body-md',
  'body-sm': 'text-body-sm',
  'label-lg': 'text-label-lg font-medium',
  'label-md': 'text-label-md font-medium',
  'label-sm': 'text-label-sm font-medium',
  /** The uppercase micro-label above a card title: the only text below 12 px. */
  eyebrow: 'text-eyebrow font-bold uppercase',
} as const;

const TONES = {
  primary: 'text-content-primary',
  strong: 'text-content-strong',
  secondary: 'text-content-secondary',
  tertiary: 'text-content-tertiary',
  muted: 'text-content-muted',
  // No faint tone: faint is for dividers and disabled glyphs, never words (VI-006).
  inverse: 'text-content-inverse',
  /** Brand amber as a word (6.29:1 on white); never `text-primary-500`. */
  brand: 'text-content-brand',
  link: 'text-content-link',
  /** On an amber fill: near-black (owner decision OD-1). */
  'on-primary': 'text-on-primary',
  /** Amounts and points: teal (OD-3). */
  money: 'text-money',
  success: 'text-success-default',
  warning: 'text-warning-default',
  error: 'text-error-default',
  info: 'text-info-default',
} as const;

export type TextVariant = keyof typeof VARIANTS;
export type TextTone = keyof typeof TONES;

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  tone?: TextTone;
  /** Layout and spacing; size, weight and colour come from `variant` and `tone`. */
  className?: string;
}

/** The classes a variant and tone resolve to, for components that cannot render `Text`. */
export function textClasses(variant: TextVariant = 'body-md', tone: TextTone = 'primary'): string {
  return `${VARIANTS[variant]} ${TONES[tone]}`;
}

export function Text({ variant = 'body-md', tone = 'primary', className, ...rest }: TextProps) {
  return <RNText className={[textClasses(variant, tone), className].filter(Boolean).join(' ')} {...rest} />;
}
