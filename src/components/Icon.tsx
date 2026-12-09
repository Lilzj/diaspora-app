import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import type { StyleProp, TextStyle } from 'react-native';
import { iconSize, useSchemeColours } from '@/design-system';

/**
 * The app's icon, drawn from Ionicons at a size from the icon scale.
 *
 * The audit counted 24 distinct icon sizes, from 6 px to 40 px, and 819 emoji
 * standing in for icons (VI-010, VI-027). An emoji draws in the font's own
 * colours, so it cannot follow the colour scheme. It also scales with the text
 * beside it, so the same pictogram changed size from screen to screen.
 *
 * `size` takes only the five steps of `iconSize`, and `tone` takes the same
 * colour roles a text class does, resolved for the active scheme. `color` is for
 * the few places a role cannot express, such as white on a photograph.
 */

export type IconName = React.ComponentProps<typeof Ionicons>['name'];
export type IconSize = keyof typeof iconSize;

const TONE_ROLES = {
  primary: 'content-primary',
  strong: 'content-strong',
  secondary: 'content-secondary',
  tertiary: 'content-tertiary',
  muted: 'content-muted',
  faint: 'content-faint',
  inverse: 'content-inverse',
  brand: 'content-brand',
  link: 'content-link',
  'on-primary': 'on-primary',
  money: 'money',
  success: 'success',
  warning: 'warning',
  error: 'error',
  info: 'info',
  'selection-control': 'selection-control',
  'on-selection-chip': 'on-selection-chip',
  'on-selection-control': 'on-selection-control',
} as const;

export type IconTone = keyof typeof TONE_ROLES;

export const ICON_TONES = Object.keys(TONE_ROLES) as IconTone[];

interface IconProps {
  name: IconName;
  size?: IconSize;
  tone?: IconTone;
  /** Only where no tone fits: white on a photograph, a third-party brand. */
  color?: string;
  /**
   * Give one only when the icon is the only thing that says what it means.
   * An icon beside a word restates the word, so by default it is hidden from
   * screen readers.
   */
  accessibilityLabel?: string;
  style?: StyleProp<TextStyle>;
  testID?: string;
}

/** The colour a tone resolves to in a set of scheme colours. */
export function iconToneColour(colours: ReturnType<typeof useSchemeColours>, tone: IconTone): string {
  return colours[TONE_ROLES[tone]];
}

export function Icon({ name, size = 'md', tone = 'primary', color, accessibilityLabel, style, testID }: IconProps) {
  const colours = useSchemeColours();
  const labelled = Boolean(accessibilityLabel);

  return (
    <Ionicons
      name={name}
      size={iconSize[size]}
      color={color ?? iconToneColour(colours, tone)}
      style={style}
      testID={testID}
      accessible={labelled}
      accessibilityRole={labelled ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
      accessibilityElementsHidden={!labelled}
      importantForAccessibility={labelled ? 'yes' : 'no-hide-descendants'}
    />
  );
}
