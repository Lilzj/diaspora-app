import React from 'react';
import { Text } from 'react-native';

/**
 * Where the tab bar puts a label: the navigator decides from the screen's width
 * (below the icon on a phone, beside it at 768 dp and wider) and passes it to a
 * label it does not draw itself.
 */
export type TabLabelPosition = 'below-icon' | 'beside-icon';

/** The tab label's type, for any label the navigator draws itself. */
export const TAB_LABEL_FONT = { fontSize: 12, fontWeight: '700' } as const;

/**
 * Below the icon. Six tabs share a phone's width: 68.5 dp each at 411 dp, 60 dp
 * at 360 dp. "Knowledge" in 12 px bold needs about 63 dp, so with the
 * navigator's own label and item padding it read "Knowled…" even on the
 * reference phone, and "Messages" went too at 360 dp (visual audit VI-089).
 * So the label spans the whole item on one line, and shrinks only where 12 px
 * does not fit.
 */
const BELOW_ICON = { marginTop: -4, marginBottom: 4, textAlign: 'center', alignSelf: 'stretch' } as const;

/**
 * Beside the icon, the item is a row that centres its children. Stretched like
 * the phone label, the label grew as tall as the tab, with its text at the top,
 * and sat about 15 dp above its icon on a tablet (Wave 5 finding 61, 17 Dec).
 * Here it keeps the navigator's own spacing (expo-router's bottom tabs): 5 dp
 * from the icon, 12 dp after, on a 24 px line.
 */
const BESIDE_ICON = { marginStart: 5, marginEnd: 12, lineHeight: 24 } as const;

interface TabLabelProps {
  label: string;
  color: string;
  position: TabLabelPosition;
}

/** A tab's label in the bottom tab bar, laid out for where the navigator put it. */
export function TabLabel({ label, color, position }: TabLabelProps) {
  return (
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.8}
      style={[TAB_LABEL_FONT, position === 'beside-icon' ? BESIDE_ICON : BELOW_ICON, { color }]}
    >
      {label}
    </Text>
  );
}
