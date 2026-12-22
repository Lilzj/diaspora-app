// What a member is told about a saved search's alerts.
//
// The button's answer said, to a screen reader only, that Diaspora could not
// watch the search yet, long after it did. The list said "as they happen". Since
// 22 Dec 2026 the first match is pushed at once and more in that hour wait for
// the daily push, so both say how often a phone can ring.

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/design-system';
import { SavedSearchRow } from '../AutomationRow';
import { SaveSearchButton } from '../ContextualAutomation';

const mockCreate = jest.fn();

jest.mock('@/hooks/automation', () => ({
  useReminders: () => ({}),
  useSavedSearchMutations: () => ({ create: { mutateAsync: mockCreate, isPending: false } }),
}));

function renderRow(alertsEnabled: boolean, alertFrequency: string) {
  render(
    <ThemeProvider>
      <SavedSearchRow
        name="Bicycles"
        querySummary="Rose Hill"
        subject="marketplace"
        alertsEnabled={alertsEnabled}
        alertFrequency={alertFrequency}
        isSimulated={false}
        onPress={jest.fn()}
        onToggleAlerts={jest.fn()}
      />
    </ThemeProvider>
  );
}

it('says that a saved search is watched, and how often a phone can ring', async () => {
  mockCreate.mockResolvedValue({});
  render(
    <ThemeProvider>
      <SaveSearchButton
        subject="marketplace"
        criteria={{ query: 'bicycle' }}
        querySummary="Bicycles"
        suggestedName="Bicycles"
      />
    </ThemeProvider>
  );

  fireEvent.press(screen.getByText('Save this search'));

  expect(await screen.findByText('We will let you know about new matches, at most once an hour.')).toBeTruthy();
  expect(
    screen.getByLabelText('Search saved. We will let you know about new matches, at most once an hour.')
  ).toBeTruthy();
  expect(mockCreate).toHaveBeenCalledWith(
    expect.objectContaining({ alertsEnabled: true, alertFrequency: 'instant' })
  );
});

it.each([
  [true, 'instant', 'Alerts on — at most one an hour'],
  [true, 'daily', 'Alerts on — daily'],
  [false, 'off', 'Alerts off'],
])('names the alerts of a search (on: %s, %s)', (alertsEnabled, alertFrequency, words) => {
  renderRow(alertsEnabled, alertFrequency);

  expect(screen.getByText(words)).toBeTruthy();
  expect(screen.getByLabelText(`Bicycles. Marketplace. Rose Hill. ${words}`)).toBeTruthy();
});
