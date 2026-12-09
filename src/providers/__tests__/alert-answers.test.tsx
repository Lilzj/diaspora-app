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
