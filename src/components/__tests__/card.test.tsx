/**
 * What the one card draws — visual audit, Wave 2g.
 *
 * Cards came with corners of 16, 20, 21 or 24 px, one of two grey edges or none,
 * and a shadow or not (VI-016, VI-028). These pin the three looks `Card` draws,
 * its padding, and a pressable card's behaviour.
 */
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import { shadow } from '@/design-system';
import { Card } from '../Card';

/** The host element that draws the card. */
function surface(text: string): ReactTestInstance {
  let node: ReactTestInstance | null = screen.getByText(text);
  while (node && !(typeof node.type === 'string' && /rounded-/.test(String(node.props.className ?? '')))) node = node.parent;
  if (!node) throw new Error('no card surface around the text');
  return node;
}

describe('Card', () => {
  it('draws the outlined card by default: card surface, line edge, 16 px corners, 16 px padding', () => {
    render(<Card><Text>Wallet</Text></Card>);
    const cls = String(surface('Wallet').props.className);

    for (const part of ['bg-surface-card', 'border', 'border-line', 'rounded-lg', 'p-4']) expect(cls.split(/\s+/)).toContain(part);
    expect(cls).not.toMatch(/rounded-(md|xl|2xl|3xl)/);
  });

  it('raises the elevated card with the card shadow and no edge', () => {
    render(<Card variant="elevated"><Text>Over the map</Text></Card>);
    const node = surface('Over the map');

    expect(String(node.props.className)).toContain('bg-surface-elevated');
    expect(String(node.props.className)).not.toMatch(/(^|\s)border(\s|$)/);
    expect(StyleSheet.flatten(node.props.style)).toMatchObject({ elevation: shadow.card.elevation });
  });

  it('draws an inset panel muted, with 12 px corners and no edge', () => {
    render(<Card variant="inset"><Text>Inside a card</Text></Card>);
    const cls = String(surface('Inside a card').props.className);

    expect(cls).toContain('bg-surface-muted');
    expect(cls).toContain('rounded-md');
    expect(cls).not.toContain('rounded-lg');
    expect(cls).not.toMatch(/(^|\s)border(\s|$)/);
  });

  it('pads by the scale, or not at all, and lets a row set its own', () => {
    const { rerender } = render(<Card padding="sm"><Text>Row</Text></Card>);
    expect(String(surface('Row').props.className)).toContain('p-3');

    rerender(<Card padding="none" className="px-4 py-3 mb-2"><Text>Row</Text></Card>);
    const cls = String(surface('Row').props.className);
    expect(cls).not.toMatch(/(^|\s)p-\d/);
    for (const part of ['px-4', 'py-3', 'mb-2']) expect(cls.split(/\s+/)).toContain(part);
  });

  it('is one button when it has an action, and says when it cannot be pressed', () => {
    const onPress = jest.fn();
    const { rerender } = render(<Card onPress={onPress} accessibilityLabel="Open Kenya"><Text>Kenya</Text></Card>);
    const button = screen.getByRole('button', { name: 'Open Kenya' });

    fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(String(button.props.className)).toContain('active:bg-surface-muted');

    rerender(<Card onPress={onPress} disabled accessibilityLabel="Open Kenya"><Text>Kenya</Text></Card>);
    expect(screen.getByRole('button', { name: 'Open Kenya' }).props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('is not a button without an action', () => {
    render(<Card><Text>Static</Text></Card>);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('hands a ref to the element it draws', () => {
    const ref = React.createRef<React.ComponentRef<typeof import('react-native').View>>();
    render(<Card ref={ref}><Text>Measured</Text></Card>);
    expect(ref.current).not.toBeNull();
  });
});
