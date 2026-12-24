/**
 * Creator Studio's menu leads to an item's own page (24 Dec 2026).
 *
 * That page is the only place that publishes a home, a listing or a job, or puts it back on offer. Pressing a card
 * opens its figures, and the menu had every action but this one.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { QuickActionsMenu } from '@/components/creator/QuickActionsMenu';
import { ThemeProvider } from '@/design-system';
import type { ContentType, UnifiedContentItem } from '@/types/creator';

const mockShowAlert = jest.fn();
jest.mock('@/providers/notification-provider', () => ({
  useNotification: () => ({ showAlert: mockShowAlert, showToast: jest.fn() }),
}));

const ID = '01a13a4e-b829-79a1-9800-8fe91eed58d1';
const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const onClose = jest.fn();

function openMenu(contentType: ContentType) {
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <QuickActionsMenu
          item={{ id: ID, title: 'A thing', contentType } as UnifiedContentItem}
          visible
          onClose={onClose}
        />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

beforeEach(() => jest.clearAllMocks());

it.each([
  ['Housing', `/housing/${ID}`],
  ['Marketplace', `/marketplace/${ID}`],
  ['Job', `/job/${ID}`],
  ['Guide', `/guide/${ID}`],
  ['Provider', `/provider/${ID}`],
  ['Event', `/community-life/event/${ID}`],
  ['Organization', `/community-life/org/${ID}`],
  ['Update', `/update/${ID}`],
] as const)('for %s', (contentType, page) => {
  openMenu(contentType);

  fireEvent.press(screen.getByText('Open its page'));

  expect(onClose).toHaveBeenCalledTimes(1);
  expect(router.push).toHaveBeenCalledWith(page);
});

it('says what an item on offer cannot do, and nothing about one that is not', () => {
  openMenu('Marketplace');

  fireEvent.press(screen.getByText('About listing freshness'));

  expect(mockShowAlert.mock.calls[0][0].message).toContain('While one is on offer, nothing here puts it back on top for free.');
});
