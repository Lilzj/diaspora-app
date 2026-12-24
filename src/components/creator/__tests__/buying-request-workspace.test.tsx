/**
 * A buying request in its owner's Creator Studio (24 Dec 2026). The menu there is where they say that they have found
 * one. It asked them to mark their own request as sold, and then said that it was.
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import MockAdapter from 'axios-mock-adapter';

import { InsightCard } from '@/components/creator/InsightCard';
import { QuickActionsMenu } from '@/components/creator/QuickActionsMenu';
import { ThemeProvider } from '@/design-system';
import { assess } from '@/lib/creator/health';
import { fetchWorkspaceContent } from '@/lib/creator/workspace';
import { HINT, PLATFORM_RUBRIC } from '@/lib/__tests__/support/content-health-rubric';
import { apiClient } from '@/lib/transport/apiClient';
import type { UnifiedContentItem } from '@/types/creator';

const mockShowToast = jest.fn();
jest.mock('@/providers/notification-provider', () => ({
  useNotification: () => ({ showAlert: jest.fn(), showToast: mockShowToast }),
}));

const ID = '01a13a4e-b829-79a1-9800-8fe91eed58d1';
const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
let api: MockAdapter;

/** The row as the workspace reads it from the server. */
async function workspaceItem(
  listingType: string,
  status = 'Active',
  amount: number | null = 2000
): Promise<UnifiedContentItem> {
  api.onGet('/marketplace/listings/mine').reply(200, {
    data: { items: [{ listingId: ID, title: 'A bicycle', listingType, status, price: { amount, currency: 'MUR' } }] },
  });
  api.onAny().reply(200, { data: { items: [] } });

  const { items } = await fetchWorkspaceContent({ id: 'me', name: 'Aline', type: 'personal', verified: false } as never);
  return items.find((item) => item.id === ID)!;
}

const draw = (node: React.ReactElement) =>
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>{node}</ThemeProvider>
    </SafeAreaProvider>
  );

beforeEach(() => {
  jest.clearAllMocks();
  api = new MockAdapter(apiClient);
});
afterEach(() => api.restore());

it.each([
  ['Wanted', 'I found what I was looking for', '"A bicycle" is now Closed.'],
  ['FixedPrice', 'Mark as sold', '"A bicycle" is now Sold.'],
])('its owner closes a %s listing with "%s"', async (listingType, label, said) => {
  draw(<QuickActionsMenu item={await workspaceItem(listingType)} visible onClose={jest.fn()} />);

  for (const words of ['I found what I was looking for', 'Mark as sold']) {
    expect([words, screen.queryByText(words) !== null]).toEqual([words, words === label]);
  }
  fireEvent.press(screen.getByText(label));

  await waitFor(() => expect(mockShowToast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Saved', message: said })));
  expect(api.history.post.map((request) => request.url)).toEqual([`/marketplace/listings/${ID}/sold`]);
});

it.each([
  ['Wanted', 'Budget', 'Closed'],
  ['FixedPrice', 'Asking price', 'Sold'],
])('the amount of a %s listing is its "%s", and once it is over it is %s', async (listingType, label, status) => {
  const item = await workspaceItem(listingType, 'Sold');
  draw(<InsightCard item={item} visible onClose={jest.fn()} />);

  expect(screen.getByText(label)).toBeTruthy();
  expect(item.currentStatus).toBe(status);
});

it.each(['Draft', 'Expired', 'Archived', 'Sold'])('a request that is %s is not shown, so nobody can close it', async (status) => {
  draw(<QuickActionsMenu item={await workspaceItem('Wanted', status)} visible onClose={jest.fn()} />);

  expect(screen.getByText('Manage comments & feedback')).toBeTruthy();
  expect(screen.queryByText('I found what I was looking for')).toBeNull();
});

it.each([
  ['Wanted', false],
  ['FixedPrice', true],
])('whoever posts a %s listing is asked for a photograph and an amount: %s', async (listingType, isAsked) => {
  const asked = assess(await workspaceItem(listingType, 'Active', null), PLATFORM_RUBRIC).recommendations.map((tip) => tip.title);

  expect([HINT.cover, HINT.price].map((hint) => asked.includes(hint))).toEqual([isAsked, isAsked]);
  expect(asked).toContain(HINT.summary);
});
