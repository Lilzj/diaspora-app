/**
 * The alert dialog leads with one answer — visual audit, Wave 2 (VI-081).
 *
 * The dialog behind every `showAlert` drew each answer as an equal block of
 * amber with a white uppercase label, so a dialog offering three choices offered
 * no lead and every label was 2.32:1. Its answers are `Button`s now: the first
 * answer that is neither a cancel nor destructive is the one amber action (OD-2),
 * every other answer is outlined, and a destructive answer is red.
 */
import React, { useEffect } from 'react';
import type { ReactTestInstance } from 'react-test-renderer';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { ThemeProvider } from '@/design-system';
import { NotificationProvider, useNotification, type AlertButton } from '@/providers/notification-provider';

function Ask({ buttons }: { buttons: AlertButton[] }) {
  const { showAlert } = useNotification();
  useEffect(() => {
    showAlert({ type: 'question', title: 'Add a photo', message: 'Where from?', buttons });
  }, [showAlert, buttons]);
  return null;
}

const classesOf = (node: { props: { className?: string } }) => (node.props.className ?? '').split(/\s+/);

function ask(buttons: AlertButton[]) {
  render(
    <ThemeProvider initialPreference="light">
      <NotificationProvider>
        <Ask buttons={buttons} />
      </NotificationProvider>
    </ThemeProvider>,
  );
}

describe('the alert dialog', () => {
  it('gives amber to the first plain answer alone, and outlines the rest', () => {
    ask([
      { text: 'Take a photo', style: 'default' },
      { text: 'Choose from library', style: 'default' },
      { text: 'Cancel', style: 'cancel' },
    ]);

    expect(classesOf(screen.getByRole('button', { name: 'Take a photo' }))).toContain('bg-primary-500');
    expect(classesOf(screen.getByText('Take a photo'))).toContain('text-on-primary');
    for (const name of ['Choose from library', 'Cancel']) {
      const answer = classesOf(screen.getByRole('button', { name }));
      expect(answer).toContain('border-line');
      expect(answer).not.toContain('bg-primary-500');
    }
  });

  it('draws a destructive answer red, beside an outlined cancel', () => {
    ask([
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive' },
    ]);

    expect(classesOf(screen.getByRole('button', { name: 'Delete' }))).toContain('bg-error-solid');
    expect(classesOf(screen.getByRole('button', { name: 'Cancel' }))).toContain('border-line');
    expect(screen.queryAllByRole('button').filter((node) => classesOf(node).includes('bg-primary-500'))).toHaveLength(0);
  });

  it('closes and answers when an answer is pressed', () => {
    jest.useFakeTimers();
    const onPress = jest.fn();
    ask([{ text: 'OK', onPress }]);

    fireEvent.press(screen.getByRole('button', { name: 'OK' }));
    jest.runAllTimers();
    expect(onPress).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });
});

/**
 * An answer is never cut off — 24 Dec 2026.
 *
 * Two answers got half a row each, on one line, whatever they said, so a phone
 * ended "Keep it running" beside "Stop promotion" in "…". Now they take a line
 * each when one needs more than its half, and a label too long for a line of its
 * own goes on to a second one.
 *
 * Nothing here lays anything out, so these hold the classes that make the layout
 * engine do it. What they come to was measured on an Android 15 emulator.
 */
describe('an answer is never cut off', () => {
  const two: AlertButton[] = [
    { text: 'Keep it running', style: 'cancel' },
    { text: 'Stop promotion', style: 'destructive' },
  ];
  const three: AlertButton[] = [
    { text: 'Take photo' },
    { text: 'Choose from gallery' },
    { text: 'Cancel', style: 'cancel' },
  ];
  const answer = ({ text }: AlertButton) => screen.getByRole('button', { name: text });

  /** The view that holds the answers. */
  function holderOf(node: ReactTestInstance): ReactTestInstance | null {
    let holder = node.parent;
    while (holder && typeof holder.type !== 'string') holder = holder.parent;
    return holder;
  }

  it('gives two answers a line each when one needs more than half the row', () => {
    ask(two);

    expect(classesOf(holderOf(answer(two[0]))!)).toEqual(expect.arrayContaining(['flex-row', 'flex-wrap']));
    for (const button of two) {
      const classes = classesOf(answer(button));
      // It starts from its label, at just under half the row, and grows into what is left.
      expect(classes).toEqual(expect.arrayContaining(['grow', 'min-w-[47%]']));
      // `flex-1` would start from nothing, and never need a second line.
      expect(classes).not.toContain('flex-1');
      expect(classes).not.toContain('w-full');
    }
  });

  it('keeps three answers one above the other, each at its own height', () => {
    ask(three);

    expect(classesOf(holderOf(answer(three[0]))!)).toContain('flex-col');
    for (const button of three) {
      expect(classesOf(answer(button))).toContain('w-full');
      // In a column with no height of its own, a share of the height is nothing.
      expect(classesOf(answer(button))).not.toEqual(expect.arrayContaining([expect.stringMatching(/^(flex-1|grow|basis-)/)]));
    }
  });

  it.each([
    ['two', two],
    ['three', three],
  ])('lets a label go on to a second line, and its button grow, with %s answers', (_, buttons) => {
    ask(buttons);

    for (const button of buttons) {
      expect(screen.getByText(button.text).props.numberOfLines).toBeUndefined();
      expect(classesOf(answer(button))).toEqual(expect.arrayContaining(['h-auto', 'min-h-12']));
    }
  });
});
