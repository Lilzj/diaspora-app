/**
 * The screen gutter — visual audit, Wave 2l (OD-8, VI-087).
 *
 * 20 dp on a phone, whatever its width. On a wider window the padding grows,
 * so the content between is never wider than 640 dp, and sits centred.
 */
import React from 'react';
import { Text, useWindowDimensions } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { layout } from '@/design-system/tokens';
import { Gutter, screenGutterFor, useScreenGutter } from '../gutter';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(),
}));

const mockWindow = (width: number) =>
  jest.mocked(useWindowDimensions).mockReturnValue({ width, height: 800, scale: 2, fontScale: 1 });

describe('screenGutterFor', () => {
  it('is the owner’s 20 dp on every phone', () => {
    for (const width of [320, 360, 393, 411, 430, 680]) expect(screenGutterFor(width)).toBe(layout.screenGutter);
    expect(layout.screenGutter).toBe(20);
  });

  it('keeps content to 640 dp, centred, on a wider window', () => {
    expect(layout.contentMaxWidth).toBe(640);
    for (const width of [681, 800, 1024, 1280]) {
      const gutter = screenGutterFor(width);
      expect(width - 2 * gutter).toBeLessThanOrEqual(641);
      expect(width - 2 * gutter).toBeGreaterThanOrEqual(639);
    }
    expect(screenGutterFor(800)).toBe(80);
  });
});

describe('Gutter and useScreenGutter', () => {
  function Probe() {
    return <Text testID="probe">{useScreenGutter()}</Text>;
  }

  it('follow the window', () => {
    mockWindow(411);
    const { rerender } = render(<Probe />);
    expect(screen.getByTestId('probe')).toHaveTextContent('20');

    mockWindow(800);
    rerender(<Probe />);
    expect(screen.getByTestId('probe')).toHaveTextContent('80');
  });

  it('pads with the gutter and lets the caller place it', () => {
    mockWindow(411);
    render(<Gutter testID="column" style={{ paddingTop: 8 }} />);
    expect(screen.getByTestId('column')).toHaveStyle({ paddingHorizontal: 20, paddingTop: 8 });
  });
});
