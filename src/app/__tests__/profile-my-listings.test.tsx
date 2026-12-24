/**
 * The way to an owner's own homes, items and businesses (24 Dec 2026).
 *
 * "My listings" was opened from the promotion page alone, so whoever wanted to put a home or an item back on offer had
 * to find its page some other way.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import MockAdapter from 'axios-mock-adapter';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { ThemeProvider } from '@/design-system';
import { NotificationProvider } from '@/providers/notification-provider';
import { apiClient } from '@/lib/transport/apiClient';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useFocusEffect: () => undefined,
  Link: ({ children }: { children: unknown }) => children,
}));

/* eslint-disable import/first */
import { router } from 'expo-router';
import ProfileScreen from '../(tabs)/profile';
/* eslint-enable import/first */

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

let api: MockAdapter;
beforeEach(() => {
  api = new MockAdapter(apiClient);
  api.onAny().reply(200, { data: {} });
});
afterEach(() => api.restore());

it('is on the Profile tab', async () => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <ProfileScreen />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );

  fireEvent.press(await screen.findByText('My listings'));

  expect(router.push).toHaveBeenCalledWith('/my-listings');
});
