/**
 * The language setting is hidden until the app has translations (20 Dec 2026,
 * the owner's decision).
 *
 * Settings offered nine languages, but no screen had strings in any of them and
 * the choice lived only while the picker was open, so picking French changed
 * nothing. Settings now lists no Language row, and the old route, which can be
 * in a member's history, sends them to Settings instead of to the picker.
 */
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { NotificationProvider } from '@/providers/notification-provider';
import SettingsScreen from '../settings';
import LanguageSettingsRoute from '../settings/language';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

it('lists no language setting', () => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <SettingsScreen />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );

  // The list itself is there.
  expect(screen.getByText('Appearance')).toBeTruthy();
  expect(screen.getByText('Notifications')).toBeTruthy();

  expect(screen.queryByText('Language')).toBeNull();
  expect(screen.queryByText('English')).toBeNull();
});

it('sends an old link to the language setting to Settings', () => {
  render(<LanguageSettingsRoute />);

  expect(router.replace).toHaveBeenCalledWith('/settings');
});
