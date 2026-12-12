// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — the screen gutter (visual audit Wave 2l, OD-8, VI-087)
//
// The audit measured three gutters across 152 screens. A member going Home →
// Wallet → Profile → Settings saw the left edge of content move 20 → 20 → 24 →
// 16 dp. The owner chose 20 (OD-8). Every screen's content now starts and ends
// on it, and no screen names the number.
//
// It is padding, not a width. On a phone it is 20 dp. On a window wider than
// 680 dp it grows, so the content between is never wider than 640 dp and sits
// centred. Tablets used to get a stretched phone, with a primary button 730 dp
// wide. Padding works in every container a screen uses, FlashList included,
// whose content style accepts little but padding.
//
// Because it grows with the window, it belongs only on things as wide as the
// window: a screen's sections, a list's content, a full-bleed band. Never
// inside a card, a row or a sheet, which already sit on the gutter.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { ScrollView, useWindowDimensions, View, type ScrollViewProps, type ViewProps } from 'react-native';
import { layout } from '@/design-system/tokens';

/** The side padding that puts content on the gutter, in a container as wide as a window `width` dp wide. */
export function screenGutterFor(width: number): number {
  return Math.max(layout.screenGutter, Math.round((width - layout.contentMaxWidth) / 2));
}

/**
 * The screen gutter for the current window, following rotation and split
 * screen. For a scroll container's content style:
 * `contentContainerStyle={{ paddingHorizontal: gutter }}`.
 */
export function useScreenGutter(): number {
  const { width } = useWindowDimensions();
  return screenGutterFor(width);
}

export interface GutterProps extends ViewProps {
  /** Places and draws the column: margins, gaps, flex, a band's background. Never horizontal padding. */
  className?: string;
}

/**
 * A screen's content, on the gutter: a section, a list's header, a footer, or
 * a full-bleed band whose background runs edge to edge while its content does
 * not.
 */
export function Gutter({ style, ...props }: GutterProps) {
  const gutter = useScreenGutter();
  return <View {...props} style={[{ paddingHorizontal: gutter }, style]} />;
}

/**
 * A horizontal row in a Gutter column that runs to the window's edges, with its
 * first and last items on the gutter: a chip row, a tab strip, a rail of cards.
 *
 * Drawn in the column, a horizontal scroller stopped at the gutter, so the row
 * looked cut off: on Automation the last status chip was clipped 20 dp from the
 * edge. Its negative margin cancels the column's padding exactly, so it belongs
 * directly in a Gutter (or a container padded by the gutter), never in a card or
 * a padded row, where it would overhang. `gutters.test.ts` holds it to that.
 */
export function BleedScrollView({ style, contentContainerStyle, ...props }: ScrollViewProps) {
  const gutter = useScreenGutter();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      {...props}
      style={[{ marginHorizontal: -gutter }, style]}
      contentContainerStyle={[{ paddingHorizontal: gutter }, contentContainerStyle]}
    />
  );
}
