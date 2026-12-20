/**
 * "Nothing here yet" only for a search that answered — 20 Dec 2026.
 *
 * The map's search asks one route per category and settles them all, so one failed layer does
 * not empty the map (§54). With every layer failed it still resolved, as an empty search, and the
 * map said "Nothing here yet — There is nothing matching your filters in this part of the map."
 * about places it could not ask about. A held search said the same. The held-read audit found it
 * (`docs/audits/held-reads-audit.md`, a local file).
 *
 * The search is the real one, through the real API client; the native map is replaced by a view
 * that draws what the screen puts on it, and the map's other reads are stubbed.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { viewportFromCenter } from '@/lib/maps/geo';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { useMapSessionStore } from '@/store/map-session';
import MapDiscoveryScreen from '@/app/map/index';

jest.mock('@/lib/maps/analytics', () => ({ trackMapsEvent: jest.fn() }));

// The search stays real; the reads it does not depend on are answered here.
jest.mock('@/hooks/maps', () => ({
  ...jest.requireActual('@/hooks/maps'),
  useCommunityAlerts: () => ({ data: [] }),
  useCurrentLocation: () => ({
    location: null,
    permission: { status: 'granted' },
    isResolving: false,
    isStale: false,
    error: null,
    isSimulated: false,
    check: () => Promise.resolve(),
    request: () => Promise.resolve(),
    refresh: () => Promise.resolve(),
    openSettings: () => Promise.resolve(true),
    canRequest: false,
  }),
  useHeatLayer: () => ({ data: undefined, isError: false, error: null, needsCountry: false }),
  useMapRealtime: () => ({ mode: 'polling', lastUpdatedAt: null }),
  useServerClusters: () => ({ isAvailable: false, page: null }),
}));

jest.mock('@/components/maps', () => {
  const mockReact = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    ...jest.requireActual('@/components/maps'),
    DiasporaMap: ({ children }: { children?: unknown }) => mockReact.createElement(View, null, children),
  };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads the whole screen; it can take longer than the default
// five seconds on a cold run.
jest.setTimeout(30000);

const LONDON = { latitude: 51.5074, longitude: -0.1278 };
const HOUSING_URL = '/housing/search';
const EVENTS_URL = '/community-life/events';
const NOTHING_FOUND = { data: { items: [], nextCursor: null, hasMore: false } };

let mock: MockAdapter;
let client: QueryClient;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  useMapSessionStore.getState().reset();
  // A map that is somewhere: the session's placeholder view has no size, and is never searched.
  useMapSessionStore.setState({ viewport: viewportFromCenter(LONDON, 8), categories: ['housing', 'event'] });
  setOnline(true);
});

afterEach(() => {
  mock.restore();
  setOnline(true);
  // The search keeps its answers for five minutes whatever the client's default, and that
  // timer would keep a lone run of this file from exiting.
  client.clear();
});

/** What the app does: the store and React Query's online manager move together. */
function setOnline(online: boolean) {
  useConnectivityStore.setState({ isOnline: online, source: online ? 'assumed' : 'observed', lastSuccessAt: null });
  onlineManager.setOnline(online);
}

function renderMap() {
  // `retryDelay: 0`: the search retries a failure once, on purpose, and the
  // test should not wait a second for it.
  client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } });

  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <MapDiscoveryScreen />
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

const asked = (url: string) => mock.history.get.filter((request) => request.url === url).length;
const nothingHereYet = () => screen.queryByText('Nothing here yet');

it('says nothing is here when every layer answered with nothing', async () => {
  mock.onGet(HOUSING_URL).reply(200, NOTHING_FOUND);
  mock.onGet(EVENTS_URL).reply(200, NOTHING_FOUND);
  renderMap();

  expect(await screen.findByText('Nothing here yet')).toBeTruthy();
});

it('keeps an answer it has while a refetch of it is held', async () => {
  mock.onGet(HOUSING_URL).reply(200, NOTHING_FOUND);
  mock.onGet(EVENTS_URL).reply(200, NOTHING_FOUND);
  useMapSessionStore.setState({ displayMode: 'list' });
  renderMap();
  expect(await screen.findByText('Nothing here yet')).toBeTruthy();

  setOnline(false);
  await act(async () => {
    void client.invalidateQueries();
  });

  expect(screen.getByText('Nothing here yet')).toBeTruthy();
  expect(screen.queryByText('No connection')).toBeNull();
});

it('says it could not search when no layer answered, and Try again asks again', async () => {
  mock.onGet(HOUSING_URL).networkError();
  mock.onGet(EVENTS_URL).networkError();
  renderMap();

  expect(await screen.findByText('No connection')).toBeTruthy();
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(nothingHereYet()).toBeNull();

  const before = asked(HOUSING_URL);
  fireEvent.press(screen.getByText('Try again'));
  await waitFor(() => expect(asked(HOUSING_URL)).toBeGreaterThan(before));
});

it('does not say nothing is here when a layer failed and the rest found nothing', async () => {
  mock.onGet(HOUSING_URL).reply(200, NOTHING_FOUND);
  mock.onGet(EVENTS_URL).reply(500, {});
  renderMap();

  expect(await screen.findByText('Something went wrong')).toBeTruthy();
  expect(nothingHereYet()).toBeNull();
  // A 5xx from a certified route is a failed read, not a service this build lacks.
  expect(screen.queryByText('Maps are limited in this build')).toBeNull();
});

it('in the list, a held search says there is no connection, claims nothing, and searches once back online', async () => {
  mock.onGet(HOUSING_URL).reply(200, NOTHING_FOUND);
  mock.onGet(EVENTS_URL).reply(200, NOTHING_FOUND);
  useMapSessionStore.setState({ displayMode: 'list' });
  setOnline(false);
  renderMap();

  expect(await screen.findByText('No connection')).toBeTruthy();
  expect(nothingHereYet()).toBeNull();
  // The offline kind says it is showing what was saved; a held search shows nothing.
  expect(screen.queryByText(/showing what was saved/)).toBeNull();
  expect(asked(HOUSING_URL)).toBe(0);

  await act(async () => {
    setOnline(true);
  });

  expect(await screen.findByText('Nothing here yet')).toBeTruthy();
});
