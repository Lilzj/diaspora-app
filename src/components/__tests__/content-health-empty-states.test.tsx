/**
 * The content check says why it has nothing to grade — 11 Dec 2026.
 *
 * With no items it said "Diaspora cannot audit your content yet", because no
 * route served a creator's own items. Four do now, and the store reads them,
 * so an empty list is one of three things: still reading, nothing answered, or
 * nothing published. Each is said as the workspace says it, and none of them
 * is graded: an empty set must never score "100%, Excellent".
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { CONTENT_WORKSPACE_UNAVAILABLE_REASON, useContentManagementStore } from '@/store/content-management';
import { ContentHealthCenterModal } from '../creator/ContentHealthCenterModal';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render draws the whole sheet, and took three seconds alone; under
// a full run it can take longer than the default five.
jest.setTimeout(30000);

const initial = useContentManagementStore.getState();
const loadContent = jest.fn();

beforeEach(() => {
  loadContent.mockClear();
  useContentManagementStore.setState(
    {
      ...initial,
      items: [],
      isLoading: false,
      isUnavailable: false,
      unavailableReason: CONTENT_WORKSPACE_UNAVAILABLE_REASON,
      coverageNote: null,
      loadContent,
    },
    true
  );
});

afterAll(() => {
  useContentManagementStore.setState(initial, true);
});

function renderCheck() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <ContentHealthCenterModal visible onClose={jest.fn()} onSelectAction={jest.fn()} />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

/** Nothing on screen grades an empty set, and the old sentence is gone. */
function expectNoGrade() {
  expect(screen.queryByText('Overall Health Score')).toBeNull();
  expect(screen.queryByText(/Excellent!/)).toBeNull();
  expect(screen.queryByText('Diaspora cannot audit your content yet')).toBeNull();
}

it('while the lists are being read, says so, and claims nothing', () => {
  useContentManagementStore.setState({ isLoading: true });
  renderCheck();

  expect(screen.getByLabelText('Reading what you have published')).toBeTruthy();
  expect(screen.queryByText('Nothing published yet')).toBeNull();
  expect(screen.queryByText('Your content could not be loaded')).toBeNull();
  expectNoGrade();
});

it('when no list answered, says the content could not be loaded, and Try again reads again', () => {
  useContentManagementStore.setState({ isUnavailable: true });
  renderCheck();

  expect(screen.getByText('Your content could not be loaded')).toBeTruthy();
  expect(screen.getByText(CONTENT_WORKSPACE_UNAVAILABLE_REASON)).toBeTruthy();
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(screen.queryByText('Nothing published yet')).toBeNull();
  expectNoGrade();

  fireEvent.press(screen.getByText('Try again'));
  expect(loadContent).toHaveBeenCalledTimes(1);
});

it('when the lists answered with nothing, says nothing is published yet, without a retry', () => {
  renderCheck();

  expect(screen.getByText('Nothing published yet')).toBeTruthy();
  expect(screen.queryByText('Try again')).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.queryByText('Your content could not be loaded')).toBeNull();
  expectNoGrade();
});

it('names any list it could not read beside "nothing published"', () => {
  useContentManagementStore.setState({ coverageNote: 'marketplace could not be loaded just now.' });
  renderCheck();

  expect(screen.getByText('Nothing published yet')).toBeTruthy();
  expect(screen.getByText(/marketplace could not be loaded just now\./)).toBeTruthy();
});
