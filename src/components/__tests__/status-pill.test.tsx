/**
 * What the one status pill draws — visual audit, Wave 2i.
 *
 * Badges came from more than ten components and four tone maps, so the same
 * state could be green in one module and grey in another (VI-064). These pin
 * what `StatusPill` draws for each tone, its two sizes, and what it says.
 */
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import { Icon } from '../Icon';
import { STATUS_ICON_TONE, STATUS_TEXT, StatusPill, type StatusTone } from '../StatusPill';
import { STATUS_TONES } from '@/lib/domain/status-tone';

/** The host element that draws the pill. */
function surface(text: string): ReactTestInstance {
  let node: ReactTestInstance | null = screen.getByText(text);
  while (node && !(typeof node.type === 'string' && /rounded-full/.test(String(node.props.className ?? '')))) node = node.parent;
  if (!node) throw new Error('no pill around the text');
  return node;
}

const classes = (node: ReactTestInstance) => String(node.props.className).split(/\s+/);

describe('StatusPill', () => {
  it.each<[StatusTone, string]>([
    ['positive', 'text-success-default'],
    ['pending', 'text-info-default'],
    ['warning', 'text-warning-default'],
    ['negative', 'text-error-default'],
    ['neutral', 'text-content-secondary'],
    ['brand', 'text-content-brand'],
  ])('draws %s words in their colour on the muted surface', (tone, words) => {
    render(<StatusPill tone={tone} label="Status" />);

    expect(classes(screen.getByText('Status'))).toContain(words);
    expect(classes(surface('Status'))).toContain('bg-surface-muted');
  });

  it('keeps colour out of the fill in every tone: the rule since the November UAT', () => {
    for (const tone of STATUS_TONES) {
      const { unmount } = render(<StatusPill tone={tone} label="Fill" />);
      expect(classes(surface('Fill')).join(' ')).not.toMatch(/bg-(success|warning|error|info|primary)/);
      unmount();
    }
  });

  it('sets its words as the uppercase micro-label', () => {
    render(<StatusPill tone="positive" label="Accepted" />);
    const words = classes(screen.getByText('Accepted'));

    for (const part of ['text-eyebrow', 'font-bold', 'uppercase']) expect(words).toContain(part);
  });

  it('is 24 px by default and 20 px small, whatever it holds', () => {
    const { rerender } = render(<StatusPill label="Processing" />);
    expect(classes(surface('Processing'))).toContain('min-h-6');

    rerender(<StatusPill label="Processing" size="sm" icon="time-outline" />);
    expect(classes(surface('Processing'))).toContain('min-h-5');
  });

  it('draws its icon in the tone, and no icon unless it is given one', () => {
    const { rerender } = render(<StatusPill tone="negative" label="Failed" icon="close-circle-outline" />);
    const icon = screen.UNSAFE_getByType(Icon);

    expect(icon.props.name).toBe('close-circle-outline');
    expect(icon.props.tone).toBe('error');
    expect(icon.props.size).toBe('xs');

    rerender(<StatusPill tone="negative" label="Failed" />);
    expect(screen.UNSAFE_queryAllByType(Icon)).toHaveLength(0);
  });

  it('is one element that says its words, or what the screen gives it to say', () => {
    const { rerender } = render(<StatusPill label="Offer made" testID="p" />);
    const node = screen.getByTestId('p');

    expect(node.props.accessible).toBe(true);
    expect(node.props.accessibilityRole).toBe('text');
    expect(node.props.accessibilityLabel).toBe('Offer made');

    rerender(<StatusPill label="Offer made" testID="p" accessibilityLabel="Application status: offer made" />);
    expect(screen.getByTestId('p').props.accessibilityLabel).toBe('Application status: offer made');
  });

  it('steps aside inside something that is already one element', () => {
    render(<StatusPill label="Approved" testID="p" accessible={false} />);

    expect(screen.getByTestId('p').props.accessible).toBe(false);
  });

  it('places itself with className without losing its look', () => {
    render(<StatusPill label="Live" className="mt-1 ml-2" />);
    const cls = classes(surface('Live'));

    for (const part of ['mt-1', 'ml-2', 'rounded-full', 'bg-surface-muted', 'self-start']) expect(cls).toContain(part);
  });

  it('maps every tone, and only through one map', () => {
    expect(Object.keys(STATUS_TEXT).sort()).toEqual([...STATUS_TONES].sort());
    expect(Object.keys(STATUS_ICON_TONE).sort()).toEqual([...STATUS_TONES].sort());
  });
});
