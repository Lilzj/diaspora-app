/**
 * The settings screen says when news that can wait arrives — 22 Dec 2026.
 *
 * It mentioned "digests" and offered none, and the server never sent one. Now one
 * push a day sums up what waited, at the hour the server names, so the screen
 * states it, and only while it is so.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import NotificationSettingsScreen from '../settings/notifications';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads a whole screen through real hooks; it can take longer
// than the default five seconds on a cold run.
jest.setTimeout(30000);

const HEADING = 'News that can wait comes once a day';

let mock: MockAdapter;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  // `status` too: a first request finding it 'unknown' starts a restore, which
  // finds no stored session and signs the member out.
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: 'member-1', accountState: 'DiasporaVerified', residenceCountry: 'GB' } as never,
  });
});

afterEach(() => {
  mock.restore();
  useAuthStore.setState({ status: 'unknown', isAuthenticated: false, user: null });
});

/** Draws the screen for a member with these settings, and waits until it has them. */
async function renderFor(settings: { push?: boolean; digestFrequency?: string; digestHour?: number }) {
  mock.onGet('/notifications/categories').reply(200, { data: [] });
  mock.onGet('/notifications/preferences').reply(200, {
    data: {
      inApp: true,
      push: settings.push ?? true,
      email: false,
      categories: [],
      communication: {
        doNotDisturb: false,
        quietHoursEnabled: false,
        quietHoursStart: 22,
        quietHoursEnd: 7,
        digestFrequency: settings.digestFrequency ?? 'Daily',
        digestHour: settings.digestHour ?? 8,
        digestDayOfWeek: 'Monday',
        language: 'en',
        timeZoneId: 'Indian/Mauritius',
        allowsMarketing: false,
        criticalOverrideEnabled: true,
      },
    },
  });

  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } })}
    >
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <NotificationSettingsScreen />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );

  await screen.findByText('Critical messages always get through');
}

it.each([
  [8, '08:00'],
  [18, '18:00'],
])('says that news that can wait arrives once a day, at the hour the server names (%i)', async (hour, time) => {
  await renderFor({ digestHour: hour });

  expect(screen.getByText(HEADING)).toBeTruthy();
  expect(
    screen.getByText(
      `Replies, reviews and badges, for example, arrive in one notification at ${time}. They are in your inbox straight away.`
    )
  ).toBeTruthy();
  expect(screen.queryByText(/digest/i)).toBeNull();
});

it.each([
  ['push is off', { push: false }],
  ['the daily push is off', { digestFrequency: 'Off' }],
])('promises nothing when %s', async (_, settings) => {
  await renderFor(settings);

  expect(screen.queryByText(HEADING)).toBeNull();
});
