/**
 * EmptyState: nothing to show, and why (visual audit, Wave 2k).
 *
 * One drawing for an empty list or screen, a feature not open yet, something
 * not there, a read that failed: a glyph in a neutral disc, a 16 px title, a
 * 14 px muted sentence read out with it, and at most two next steps drawn by
 * Button, outlined unless one is the screen's one primary action (OD-2).
 */
import React from 'react';
import { View } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '@/design-system';
import { EmptyState, spoken } from '@/components/EmptyState';

const themed = (ui: React.ReactElement) => render(<ThemeProvider>{ui}</ThemeProvider>);

type Host = { type: unknown; parent: Host | null; props: { className?: string } };
/** The nearest host element above a found one: `.parent` can be a composite. */
const hostAbove = (node: Host): Host => {
  let up = node.parent;
  while (up && typeof up.type !== 'string') up = up.parent;
  if (!up) throw new Error('no host element above');
  return up;
};

describe('EmptyState', () => {
  it('draws a neutral disc, a 16 px title and a 14 px muted sentence', () => {
    themed(<EmptyState icon="briefcase-outline" title="No jobs yet" message="Jobs you post appear here." />);

    const disc = screen.UNSAFE_getAllByType(View).find((v) => String(v.props.className).includes('rounded-full'));
    expect(disc?.props.className).toContain('bg-subtle');
    expect(screen.getByText('No jobs yet').props.className).toContain('text-base font-semibold text-content-primary');
    expect(screen.getByText('Jobs you post appear here.').props.className).toContain('text-sm text-content-muted');
  });

  it('reads title and sentence out as one heading', () => {
    themed(<EmptyState title="No jobs yet" message="Jobs you post appear here." testID="jobs-empty" />);

    expect(screen.getByRole('header', { name: 'No jobs yet. Jobs you post appear here.' })).toBeTruthy();
    expect(screen.getByTestId('jobs-empty')).toBeTruthy();
  });

  it('announces a read that failed as an alert, not a heading', () => {
    themed(<EmptyState alert title="Jobs could not be loaded." message="Check your connection." />);

    expect(screen.getByRole('alert', { name: 'Jobs could not be loaded. Check your connection.' })).toBeTruthy();
    expect(screen.queryByRole('header')).toBeNull();
  });

  it('draws next steps outlined, and amber only for the screen’s one primary action', () => {
    const clear = jest.fn();
    themed(
      <EmptyState
        title="Nothing matches"
        actions={[
          { label: 'Start verification', onPress: jest.fn(), primary: true },
          { label: 'Clear filters', onPress: clear },
        ]}
      />
    );

    expect(screen.getByLabelText('Start verification').props.className).toContain('bg-primary-500');
    expect(screen.getByLabelText('Clear filters').props.className).toContain('border-line');
    expect(screen.getByLabelText('Clear filters').props.className).not.toContain('bg-primary-500');
    fireEvent.press(screen.getByLabelText('Clear filters'));
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it('draws at most two steps, and skips a step the screen does not offer', () => {
    const step = (label: string) => ({ label, onPress: jest.fn() });
    themed(<EmptyState title="Nothing here" actions={[null, step('One'), false, step('Two'), step('Three')]} />);

    expect(screen.getByLabelText('One')).toBeTruthy();
    expect(screen.getByLabelText('Two')).toBeTruthy();
    expect(screen.queryByLabelText('Three')).toBeNull();
  });

  it('fills and centres a screen that has nothing else, and is placed by className', () => {
    themed(<EmptyState layout="screen" title="This job is not available" className="mt-4" />);

    const frame = hostAbove(screen.getByRole('header'));
    expect(frame.props.className).toContain('flex-1');
    expect(frame.props.className).toContain('justify-center');
    expect(frame.props.className).toContain('mt-4');
  });

  it('never reads a full stop twice when the title already ends a sentence', () => {
    expect(spoken('Your invoices could not be loaded.', 'Check your connection.')).toBe(
      'Your invoices could not be loaded. Check your connection.'
    );
    expect(spoken('No jobs yet', 'Jobs you post appear here.')).toBe('No jobs yet. Jobs you post appear here.');
    expect(spoken('No jobs yet')).toBe('No jobs yet');
  });
});
