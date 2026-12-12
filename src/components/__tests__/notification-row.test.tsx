/**
 * A notification row's icon disc and separator show, read or unread, in both schemes.
 *
 * Until 12 Dec 2026 both were drawn in an unread row's own colour. The disc was
 * filled `surface-muted`, like the row, and the line under the row was `faint`,
 * which is `surface-muted`'s value in both schemes. On every unread notification
 * the disc vanished and left its glyph bare on the row, and there was no line
 * between one unread row and the next. Both were seen on the emulator, in light
 * and dark, during the gutter check (Wave 2l). Nothing else could see them,
 * because each colour was valid alone.
 *
 * Colours are compared through `schemeColours`, not as class names. Two roles can
 * be one colour in a scheme (`faint` is `surface-muted` in both; `surface-elevated`
 * is the card in light and `surface-muted` in dark), so different classes prove
 * nothing.
 */
import React from 'react';
import { View } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '@/design-system';
import { schemeColours, type SchemeColourRole } from '@/design-system/tokens';
import { NotificationItem } from '../NotificationItem';

/**
 * The least the disc or the line may stand off a row. `subtle` on an unread dark
 * row is the faintest pairing here, at 1.11:1, and the emulator shows both.
 */
const FLOOR = 1.1;

type Instance = { props: { className?: unknown; children?: React.ReactNode }; parent: Instance | null };

/** WCAG 2 contrast between two `#RRGGBB` colours. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const channel = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(bl);
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The scheme role a class prefix names on an element: `bg-surface-muted` with `bg` is `surface-muted`. */
function role(node: Instance | null, prefix: 'bg' | 'border'): SchemeColourRole | undefined {
  return String(node?.props.className ?? '')
    .split(/\s+/)
    .map((cls) => new RegExp(`^${prefix}-(.+)$`).exec(cls)?.[1])
    .find((name): name is SchemeColourRole => !!name && name in schemeColours.light);
}

/** Draws one row, and returns the disc's fill, the row's fill and the line under the row. */
function drawRow(isRead: boolean) {
  render(
    <ThemeProvider>
      <NotificationItem
        id="n-1"
        title="You earned a badge"
        body="You have been awarded a badge."
        category="Review"
        isRead={isRead}
        createdAt="2026-12-12T10:00:00Z"
      />
    </ThemeProvider>
  );
  // The disc is the round view that holds something; the unread dot is round and empty.
  const disc = screen
    .UNSAFE_getAllByType(View)
    .find((v) => /\brounded-full\b/.test(String(v.props.className)) && React.Children.count(v.props.children) > 0) as
    | Instance
    | undefined;
  let row = disc?.parent ?? null;
  while (row && !role(row, 'bg')) row = row.parent;
  return { disc: role(disc ?? null, 'bg'), fill: role(row, 'bg'), line: role(row, 'border') };
}

describe.each([
  ['an unread', false],
  ['a read', true],
])('%s notification', (_label, isRead) => {
  it.each(['light', 'dark'] as const)('draws its icon disc apart from the row in %s', (scheme) => {
    const { disc, fill } = drawRow(isRead);
    expect(disc).toBeDefined();
    expect(fill).toBeDefined();
    const colours = schemeColours[scheme] as Record<string, string>;
    expect(colours[disc!]).not.toBe(colours[fill!]);
    expect(contrast(colours[disc!], colours[fill!])).toBeGreaterThanOrEqual(FLOOR);
  });

  it.each(['light', 'dark'] as const)('draws the line under it apart from the row in %s', (scheme) => {
    const { line, fill } = drawRow(isRead);
    expect(line).toBeDefined();
    expect(fill).toBeDefined();
    const colours = schemeColours[scheme] as Record<string, string>;
    expect(colours[line!]).not.toBe(colours[fill!]);
    expect(contrast(colours[line!], colours[fill!])).toBeGreaterThanOrEqual(FLOOR);
  });
});
