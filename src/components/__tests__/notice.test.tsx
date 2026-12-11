/**
 * What the one notice draws — visual audit, Wave 2h.
 *
 * Notices came as 13 module copies and some 80 hand-drawn panels, pale amber
 * whatever they meant, some ending in an internal code (VI-069). These pin the
 * five tones `Notice` draws, its two sizes, and how a screen reader meets it.
 */
import React from 'react';
import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import { Notice, NoticeText, type NoticeTone } from '../Notice';

/** The host element that draws the notice. */
function surface(text: string): ReactTestInstance {
  let node: ReactTestInstance | null = screen.getByText(text);
  while (node && !(typeof node.type === 'string' && /rounded-/.test(String(node.props.className ?? '')))) node = node.parent;
  if (!node) throw new Error('no notice surface around the text');
  return node;
}

const classes = (text: string) => String(surface(text).props.className).split(/\s+/);

describe('Notice', () => {
  it.each<[NoticeTone, string[]]>([
    ['info', ['bg-info-default/10', 'border-info-default/30']],
    ['warning', ['bg-warning-default/10', 'border-warning-default/30']],
    ['error', ['bg-error-default/10', 'border-error-default/30']],
    ['success', ['bg-success-default/10', 'border-success-default/30']],
    ['unavailable', ['bg-surface-muted', 'border-line']],
  ])('draws %s with its fill and edge, 16 px corners and padding', (tone, parts) => {
    render(<Notice tone={tone}>A message</Notice>);
    const cls = classes('A message');

    for (const part of [...parts, 'border', 'rounded-lg', 'p-4']) expect(cls).toContain(part);
  });

  it('never fills with the fixed light surfaces, which do not follow dark mode', () => {
    for (const tone of ['info', 'warning', 'error', 'success', 'unavailable'] as NoticeTone[]) {
      const { unmount } = render(<Notice tone={tone}>Fill</Notice>);
      expect(classes('Fill').join(' ')).not.toMatch(/bg-(info|warning|error|success)-(surface|darkSurface|subtle)\b/);
      unmount();
    }
  });

  it('is compact inside a card: 12 px corners and padding', () => {
    render(<Notice compact>Inside a card</Notice>);
    const cls = classes('Inside a card');

    expect(cls).toContain('rounded-md');
    expect(cls).toContain('p-3');
    expect(cls).not.toContain('rounded-lg');
    expect(cls).not.toContain('p-4');
  });

  it('is one accessible element, read as its title and message, when it has nothing to press', () => {
    render(
      <Notice tone="unavailable" title="Not available yet" testID="gap">
        Diaspora cannot send email yet.
      </Notice>,
    );
    const node = screen.getByTestId('gap');

    expect(node.props.accessible).toBe(true);
    expect(node.props.accessibilityLabel).toBe('Not available yet. Diaspora cannot send email yet.');
    expect(screen.getByText('Not available yet')).toBeTruthy();
    expect(screen.getByText('Diaspora cannot send email yet.')).toBeTruthy();
  });

  it('sets text children as one paragraph, however the screen built the string', () => {
    const count = 3;
    render(<Notice testID="n">You have {count} drafts.</Notice>);

    expect(screen.getByText('You have 3 drafts.')).toBeTruthy();
    expect(screen.getByTestId('n').props.accessibilityLabel).toBe('You have 3 drafts.');
  });

  it('keeps a role the screen gives it, so an error can be announced as an alert', () => {
    render(
      <Notice tone="error" testID="n" accessibilityRole="alert">
        The end date is before the start date.
      </Notice>,
    );

    expect(screen.getByTestId('n').props.accessibilityRole).toBe('alert');
    expect(screen.getByTestId('n').props.accessible).toBe(true);
  });

  it('steps aside inside something that is already one element', () => {
    render(
      <Notice testID="n" accessible={false}>
        Read how to trade safely.
      </Notice>,
    );

    expect(screen.getByTestId('n').props.accessible).toBe(false);
  });

  it('keeps its buttons reachable: a notice with actions is not one element', () => {
    const retry = jest.fn();
    render(
      <Notice tone="error" title="Could not load" testID="n" actions={[{ label: 'Try again', onPress: retry }]}>
        Check your connection.
      </Notice>,
    );

    expect(screen.getByTestId('n').props.accessible).toBeFalsy();
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('draws its actions as small outline buttons, never the primary', () => {
    render(<Notice actions={[{ label: 'Open settings', onPress: jest.fn() }]}>Location is off.</Notice>);
    const button = screen.getByRole('button', { name: 'Open settings' });
    const cls = String(button.props.className);

    expect(cls).toContain('h-10');
    expect(cls).not.toContain('bg-primary-500');
    expect(cls).not.toContain('w-full');
  });

  it('adds a close button with onDismiss', () => {
    const dismiss = jest.fn();
    render(<Notice onDismiss={dismiss} dismissLabel="Hide this tip">Swipe to archive.</Notice>);

    fireEvent.press(screen.getByRole('button', { name: 'Hide this tip' }));
    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  it('draws rich children as given, and is not one element unless the screen labels it', () => {
    const { rerender } = render(
      <Notice title="Partly connected" testID="n">
        <NoticeText>Real: the amount raised.</NoticeText>
        <NoticeText className="mt-1">Simulated: the donor trend.</NoticeText>
      </Notice>,
    );

    expect(screen.getByText('Real: the amount raised.')).toBeTruthy();
    expect(screen.getByTestId('n').props.accessible).toBeFalsy();

    rerender(
      <Notice title="Partly connected" testID="n" accessibilityLabel="Partly connected. Real: the amount raised.">
        <Text>Real: the amount raised.</Text>
      </Notice>,
    );
    expect(screen.getByTestId('n').props.accessible).toBe(true);
    expect(screen.getByTestId('n').props.accessibilityLabel).toBe('Partly connected. Real: the amount raised.');
  });

  it('places itself with className without losing its look', () => {
    render(<Notice className="mt-4 mb-2">Placed</Notice>);
    const cls = classes('Placed');

    for (const part of ['mt-4', 'mb-2', 'rounded-lg', 'p-4', 'border']) expect(cls).toContain(part);
  });
});
