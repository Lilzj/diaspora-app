/**
 * The bottom tab bar's label — VI-089 (8 Dec) and Wave 5 finding 61 (17 Dec).
 *
 * Below the icon, on a phone, the label spans the whole tab on one line and
 * shrinks only where 12 px does not fit, so "Knowledge" and "Messages" are whole
 * at 360 dp. At 768 dp and wider the navigator puts the label beside its icon,
 * in a row that centres its children; the phone styling there stretched the
 * label as tall as the tab and left it about 15 dp above its icon. These tests
 * hold both layouts, and that the tab layout passes the navigator's position on.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { StyleSheet, type TextStyle } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { TabLabel, TAB_LABEL_FONT, type TabLabelPosition } from '../TabLabel';

function renderLabel(position: TabLabelPosition) {
  render(<TabLabel label="Knowledge" color="#123456" position={position} />);
  const node = screen.getByText('Knowledge');
  return { node, style: StyleSheet.flatten(node.props.style) as TextStyle };
}

describe('TabLabel', () => {
  it('spans the tab below the icon, on one line that shrinks to fit (VI-089)', () => {
    const { node, style } = renderLabel('below-icon');

    expect(node.props.numberOfLines).toBe(1);
    expect(node.props.adjustsFontSizeToFit).toBe(true);
    expect(style).toMatchObject({ ...TAB_LABEL_FONT, alignSelf: 'stretch', textAlign: 'center', color: '#123456' });
  });

  it('sits level with its icon beside it: not stretched, not lifted (finding 61)', () => {
    const { node, style } = renderLabel('beside-icon');

    // The row centres it only if the label does not set its own alignment.
    expect(style.alignSelf).toBeUndefined();
    expect(style.marginTop ?? 0).toBeGreaterThanOrEqual(0);
    expect(style).toMatchObject({ ...TAB_LABEL_FONT, marginStart: 5, color: '#123456' });
    expect(node.props.numberOfLines).toBe(1);
  });
});

describe('the tab layout', () => {
  const layout = fs.readFileSync(path.join(process.cwd(), 'src', 'app', '(tabs)', '_layout.tsx'), 'utf8');

  it("hands the navigator's label position to TabLabel", () => {
    expect(layout).toMatch(/tabBarLabel:\s*\(\{[^}]*\bposition\b[^}]*\}\)\s*=>/);
    expect(layout).toContain('<TabLabel');
    expect(layout).toContain('position={position}');
  });

  it('leaves the phone-only stretch to TabLabel', () => {
    // A label stretched in the layout itself would be stretched beside the icon too.
    expect(layout).not.toMatch(/alignSelf:\s*'stretch'/);
  });
});
