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
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ThemeProvider } from '@/design-system';
import { darkTokens, lightTokens, schemeColours, type SchemeColourRole } from '@/design-system/tokens';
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

/**
 * The inbox's rows, as the inbox draws them (visual audit VI-067, Wave 3h).
 *
 * Every row said "⇠ Swipe" and carried an amber unread dot: the same hint and the
 * same warm mark down the whole list. The hint is said once, on the row the inbox
 * teaches the gesture on, and unread is the badge colour the bell and the Messages
 * tab count it in.
 */
describe('an inbox row', () => {
  // A row that can be deleted is a `ReanimatedSwipeable`, which gesture-handler 3 renders
  // only inside the root view the app's provider stack puts outermost.
  const draw = (props: { isRead: boolean; showSwipeHint?: boolean }) =>
    render(
      <GestureHandlerRootView>
        <ThemeProvider>
          <NotificationItem
            id="n-2"
            title="Someone replied"
            body="Your question has an answer."
            category="Review"
            createdAt="2026-12-12T10:00:00Z"
            onDelete={() => undefined}
            {...props}
          />
        </ThemeProvider>
      </GestureHandlerRootView>
    );

  it('says it can be swiped when it is the row that teaches it', () => {
    draw({ isRead: false, showSwipeHint: true });
    expect(screen.getByText(/Swipe/)).toBeTruthy();
  });

  it('does not repeat the hint on every other row', () => {
    draw({ isRead: false });
    expect(screen.queryByText(/Swipe/)).toBeNull();
  });

  it('marks unread in the badge colour, not amber', () => {
    draw({ isRead: false });
    // The dot is the small round view with nothing in it.
    const dot = screen
      .UNSAFE_getAllByType(View)
      .find((v) => /\bw-2\b/.test(String(v.props.className)) && /\brounded-full\b/.test(String(v.props.className)));
    expect(dot).toBeDefined();
    const fill = (dot!.props.style as { backgroundColor?: string }).backgroundColor;
    expect([lightTokens.color.navigation.badge, darkTokens.color.navigation.badge]).toContain(fill);
  });

  it('has no unread mark once read', () => {
    draw({ isRead: true });
    const dot = screen
      .UNSAFE_getAllByType(View)
      .find((v) => /\bw-2\b/.test(String(v.props.className)) && /\brounded-full\b/.test(String(v.props.className)));
    expect(dot).toBeUndefined();
  });
});
