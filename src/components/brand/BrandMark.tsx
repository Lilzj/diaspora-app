import React from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';

/**
 * The Diaspora mark, on a white disc.
 *
 * The artwork is `assets/brand/diaspora-mark.png`: the mark cut out of
 * `assets/diaspora-logo.png` with a real alpha channel (the original has a
 * transparency checkerboard painted into its pixels, visual audit VI-002).
 *
 * The disc is white in both colour schemes on purpose. The mark's lower half is
 * navy, which disappears on a dark surface, and the mark is not ours to
 * recolour; so wherever it appears it sits on white, the way the dark-mode
 * splash screen shows it. `bg-white` is used rather than `bg-surface-card`
 * because this is the one surface that must *not* follow the scheme.
 *
 * The mark fills the disc in the same proportion as the splash image: its
 * farthest point from the centre is 0.68 of the disc's radius.
 */
const MARK = require('../../../assets/brand/diaspora-mark.png');

/** The artwork's width over its height (575 × 600). */
const MARK_ASPECT = 575 / 600;
/** Mark height as a share of the disc's diameter: (0.34 × diameter) ÷ the mark's 0.654 radius-to-height ratio. */
const MARK_SHARE = 0.52;

export interface BrandMarkProps {
  /** Diameter of the disc, in dp. */
  size?: number;
  /** A hairline ring, for a white disc on a white surface. */
  bordered?: boolean;
}

export function BrandMark({ size = 96, bordered = false }: BrandMarkProps) {
  const markHeight = Math.round(size * MARK_SHARE);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Diaspora"
      className={`bg-white items-center justify-center ${bordered ? 'border border-subtle' : ''}`}
      style={{ width: size, height: size, borderRadius: size / 2 }}
    >
      <Image
        source={MARK}
        style={{ width: Math.round(markHeight * MARK_ASPECT), height: markHeight }}
        contentFit="contain"
      />
    </View>
  );
}
