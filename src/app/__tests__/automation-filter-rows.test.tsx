/**
 * The list on “Saved searches” and on “History” starts right under the filters — 25 Dec 2026.
 *
 * The filters are a row that scrolls sideways. Like every `ScrollView`, it takes what
 * height is left on a page, and it shared that with the list: half of each page was empty.
 *
 * Jest lays nothing out, so this reads what the row asks for.
 */
import React from 'react';
import { ScrollView } from 'react-native';
import MockAdapter from 'axios-mock-adapter';
import { render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import AutomationHistoryScreen from '../automation/history';
import SavedSearchesScreen from '../automation/searches';

const METRICS = {
  frame: { x: 0, y: 0, width: 320, height: 568 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

jest.setTimeout(30000);

it.each([
  ['Saved searches', SavedSearchesScreen, 'Housing'],
  ['History', AutomationHistoryScreen, 'Skipped'],
])('“%s” gives its filters no more height than they need', async (_title, Page, aFilter) => {
  // `status` as well: an unknown status starts the keystore restore on the first
  // request, which finds no session and signs the member out mid-test.
  useAuthStore.setState({ status: 'authenticated', isAuthenticated: true, user: { userId: 'me' } as never });
  const mock = new MockAdapter(apiClient);
  mock.onGet('/automations/saved-searches').reply(200, { data: [] });
  mock.onGet('/automations/runs').reply(200, { data: { items: [], nextCursor: null, totalCount: 0 } });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <Page />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
  await waitFor(() => expect(client.isFetching()).toBe(0));

  const [row, ...others] = screen.UNSAFE_getAllByType(ScrollView).filter(({ props }) => props.horizontal);
  expect(others).toEqual([]);
  expect(row.findAll(({ props }) => props.children === aFilter)).not.toEqual([]);
  expect(String(row.props.className).split(' ')).toContain('grow-0');

  client.clear();
  mock.restore();
});
