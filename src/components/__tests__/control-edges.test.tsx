/**
 * A control with nothing else to show it is there has an edge at 3:1 (WCAG 1.4.11, Wave 4f).
 *
 * An empty field is only its edge, and a switch that is off is only its track:
 * they drew `line`, the hairline of cards and dividers, 1.5:1 on the page in
 * light and 1.4–1.8:1 in dark. The roadmap's check is "inputs visibly bounded in
 * both schemes". They draw `edge` now, 3:1 or more on the page, a card and the
 * muted surface. `line` stays the hairline: a card's words show what it is.
 *
 * Status pills, the roadmap's other 4f item, already carry a word and take an
 * icon (`StatusPill`'s `label` and `icon`), so colour is never alone there.
 */
import React from 'react';
import { StyleSheet, Switch, useColorScheme } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { ThemeProvider, schemeColours } from '@/design-system';
import { contrast } from '@/lib/__tests__/support/contrast';
import { Input } from '../Input';
import { Toggle } from '../Toggle';
import { StatusPill } from '../StatusPill';

const SCHEMES = ['light', 'dark'] as const;
type Scheme = (typeof SCHEMES)[number];

const inScheme = (scheme: Scheme, element: React.ReactElement) => {
  jest.mocked(useColorScheme).mockReturnValue(scheme);
  return render(<ThemeProvider initialPreference={scheme}>{element}</ThemeProvider>);
};

/** The colour of the one edge the field draws. */
const fieldEdge = () => {
  const edged = screen.UNSAFE_root.findAll(
    (node) => typeof node.type === 'string' && Boolean(StyleSheet.flatten(node.props.style)?.borderColor)
  );
  return StyleSheet.flatten(edged[0].props.style).borderColor;
};

describe.each(SCHEMES)('a control’s edge, in the %s scheme', (scheme) => {
  const colours = schemeColours[scheme];

  it('reads at 3:1 or more on the page, a card and the muted surface', () => {
    for (const surface of ['surface-background', 'surface-card', 'surface-muted'] as const) {
      expect(contrast(colours.edge, colours[surface])).toBeGreaterThanOrEqual(3);
    }
    // The hairline is not an edge: it stays as light as a card's outline should be.
    expect(contrast(colours.line, colours['surface-background'])).toBeLessThan(3);
  });

  it('bounds an empty field and a search field, and leaves a disabled one faint', () => {
    inScheme(scheme, <Input label="Name" value="" onChangeText={() => undefined} />);
    expect(fieldEdge()).toBe(colours.edge);
    screen.unmount();

    inScheme(scheme, <Input variant="search" value="" onChangeText={() => undefined} accessibilityLabel="Search" />);
    expect(fieldEdge()).toBe(colours.edge);
    screen.unmount();

    inScheme(scheme, <Input label="Name" value="Ade" editable={false} onChangeText={() => undefined} />);
    expect(fieldEdge()).toBe(colours.subtle);
  });

  it('draws a switch that is off with its track at the edge colour', () => {
    inScheme(scheme, <Toggle value={false} onValueChange={() => undefined} accessibilityLabel="Notifications" />);
    const toggle = screen.UNSAFE_getByType(Switch);
    expect(toggle.props.trackColor.false).toBe(colours.edge);
    expect(toggle.props.ios_backgroundColor).toBe(colours.edge);
  });
});

describe('a status pill', () => {
  it('says its status in words, with room for an icon', () => {
    inScheme('light', <StatusPill label="Paid" tone="positive" icon="checkmark-circle-outline" />);
    expect(screen.getByText('Paid')).toBeTruthy();
  });
});
