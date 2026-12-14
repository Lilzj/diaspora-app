/**
 * The home page against a listing exactly as the server sent it (14 Oct 2026).
 * A member published "3 bedroom duplex for rent" and opening it crashed the app.
 */
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import MockAdapter from 'axios-mock-adapter';
import { ThemeProvider } from '@/design-system';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { apiClient } from '@/lib/transport/apiClient';

const LIVE = require('./fixtures-housing-detail-live.json');

jest.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
  Link: ({ children }: { children: unknown }) => children,
  useLocalSearchParams: () => ({ id: '01a13a4e-b829-79a1-9800-8fe91eed58d1' }),
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
}));
jest.mock('@/hooks/usePullToRefresh', () => ({
  useRefreshControl: () => undefined,
  useEffectRefresh: () => ({ nonce: 0, refreshControl: undefined }),
}));
jest.mock('@/providers/notification-provider', () => ({
  ...jest.requireActual('@/providers/notification-provider'),
  useNotification: () => ({ showAlert: jest.fn(), showToast: jest.fn() }),
}));

// eslint-disable-next-line import/first
import HousingDetail from '../housing/[id]';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function renderHome() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <HousingDetail />
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
  return client;
}

describe('housing detail with the live payload', () => {
  let api: MockAdapter;
  beforeEach(() => {
    api = new MockAdapter(apiClient);
    api.onGet(/\/housing\/listings\/[^/]+$/).reply(200, LIVE);
    // The catalogue is a list on the server (`IReadOnlyList<CurrencyResponse>`).
    // Answered as a page like the rest, `{ items: [] }`, the pay button's
    // `catalogue.find` threw and took the page down.
    api.onGet(/\/financial\/currencies$/).reply(200, { data: [] });
    api.onAny().reply(200, { data: { items: [] } });
  });
  afterEach(() => api.restore());

  it('renders the home instead of throwing', async () => {
    const client = renderHome();

    await waitFor(() => expect(screen.getAllByText(/3 bedroom duplex for rent/).length).toBeGreaterThan(0), {
      timeout: 20000,
    });

    // And it still stands once every request is answered. On CI (#57, #65) a
    // reply that landed after the first paint took the page down, and the test
    // passed only when it looked before that reply arrived.
    await waitFor(() => expect(client.isFetching()).toBe(0), { timeout: 20000 });
    expect(screen.getAllByText(/3 bedroom duplex for rent/).length).toBeGreaterThan(0);
  }, 40000);
});

// The page read `listingType`, `propertyType` and `viewCount`, which the read
// never sends, and printed furnishing and lease as keys: on a phone the chips
// said "·" and "VIEWS", and the facts "FullyEquipped" and "Lease: LongTerm"
// (13 Dec 2026). Its own handlers, in order: a mock adapter answers from the
// first that matches, so a catalogue added after `onAny` would never be read.
describe('housing detail says what the read sends, in words', () => {
  let api: MockAdapter;
  beforeEach(() => {
    api = new MockAdapter(apiClient);
    // One view, so the chip has to say "view" and not "views".
    api.onGet(/\/housing\/listings\/[^/]+$/).reply(200, {
      ...LIVE,
      data: { ...LIVE.data, engagement: { ...LIVE.data.engagement, viewCount: 1 } },
    });
    api.onGet(/\/housing\/listing-options$/).reply(200, {
      data: {
        furnishing: [{ key: 'FullyEquipped', label: 'Fully equipped' }],
        leaseTypes: [{ key: 'LongTerm', label: 'Long term' }],
      },
    });
    api.onGet(/\/financial\/currencies$/).reply(200, { data: [] });
    api.onAny().reply(200, { data: { items: [] } });
  });
  afterEach(() => api.restore());

  it('names the home, counts its views, and words its furnishing and lease', async () => {
    renderHome();

    await waitFor(() => expect(screen.getByText('Duplex · Rent')).toBeTruthy(), { timeout: 20000 });
    expect(screen.getByText('1 view')).toBeTruthy();
    expect(screen.getByText('Fully equipped')).toBeTruthy();
    expect(screen.getByText('Lease: Long term')).toBeTruthy();
    expect(screen.queryByText(/FullyEquipped|LongTerm/)).toBeNull();
  }, 40000);
});
