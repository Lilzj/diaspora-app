/**
 * "Nothing here yet" makes way for a layer's note (7 Dec 2026).
 *
 * With nothing in view, the map draws a "Nothing here yet" card near its foot. A layer's note sits
 * at the foot of the map too, and the card was drawn over it, covering the start of what the
 * layer's figures cannot tell you: the part §23, §25 and §26 require to be read in full. The card
 * now waits while a note is drawn and comes back once the note is closed.
 *
 * These tests render the map screen itself. The map is native, so it is replaced by a view that
 * draws what the screen puts on top of it, plus the one control they need: the button that opens
 * the layer row. The note, the card and the layer row are the real ones.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { useMapSessionStore } from '@/store/map-session';
import { heatLayerDefinition, type CertifiedHeatLayer } from '@/lib/maps/geo-client';
import MapDiscoveryScreen from '@/app/map/index';

const mockHeat = jest.fn();
const mockSearch = jest.fn();

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: () => ({}),
}));

jest.mock('@/lib/maps/analytics', () => ({ trackMapsEvent: jest.fn() }));

jest.mock('@/hooks/maps', () => ({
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
  useHeatLayer: () => mockHeat(),
  useMapRealtime: () => ({ mode: 'polling', lastUpdatedAt: null }),
  useMapSearch: () => mockSearch(),
  useServerClusters: () => ({ isAvailable: false, page: null }),
}));

jest.mock('@/components/maps', () => {
  const mockReact = jest.requireActual('react');
  const { Pressable, View } = jest.requireActual('react-native');
  return {
    ...jest.requireActual('@/components/maps'),
    DiasporaMap: ({ children, chrome }: { children?: unknown; chrome?: { onOpenLayers?: () => void } }) =>
      mockReact.createElement(
        View,
        null,
        mockReact.createElement(Pressable, {
          accessibilityRole: 'button',
          accessibilityLabel: 'Choose a map layer',
          onPress: chrome?.onOpenLayers,
        }),
        children
      ),
  };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

/** The community activity layer as the server sends it for an empty view: nothing counted yet. */
function communityActivity(): CertifiedHeatLayer {
  return {
    layer: heatLayerDefinition('community-activity'),
    points: [],
    scale: 'relative-to-viewport',
    minValue: 0,
    maxValue: 0,
    freshness: { computedAt: '2026-12-07T03:00:00Z', sourceName: 'Diaspora platform content' },
    bounds: { north: -20.1, south: -20.4, east: 57.6, west: 57.3 },
    unit: 'updates',
    source: 'backend',
    suppressedCells: 0,
    minimumCellCount: 1,
    withheldCells: [],
    isAvailable: true,
    unavailableReason: null,
    currency: null,
    timeRange: '30d',
    timeBasis: 'published',
    from: null,
    to: null,
    licence: null,
    attribution: null,
    cellSizeDegrees: 0.01,
    truncated: false,
  };
}

const loaded = (data: CertifiedHeatLayer) => ({ data, isError: false, error: null, needsCountry: false });
const loading = { data: undefined, isError: false, error: null, needsCountry: false };

/** A view with nothing in it, searched and settled. */
const nothingInView = {
  data: { results: [], counts: {}, hasSimulatedResults: false },
  isLoading: false,
  isFetching: false,
  isError: false,
  error: null,
  isViewportDirty: false,
  searchThisArea: jest.fn(),
  refetch: jest.fn(),
};

/** Renders the screen, then lets the theme read back its stored preference. */
async function renderMap() {
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <MapDiscoveryScreen />
      </ThemeProvider>
    </SafeAreaProvider>
  );
  await act(async () => {});
}

const nothingHereYet = () => screen.queryByText('Nothing here yet');

beforeEach(() => {
  useMapSessionStore.getState().reset();
  mockSearch.mockReturnValue(nothingInView);
  mockHeat.mockReturnValue(loading);
});

describe('"Nothing here yet" on the map', () => {
  it('shows with no layer on', async () => {
    await renderMap();

    expect(nothingHereYet()).toBeTruthy();
  });

  it("stays off a layer's note, and comes back once the note is closed", async () => {
    const data = communityActivity();
    useMapSessionStore.getState().setActiveLayer('community-activity');
    mockHeat.mockReturnValue(loaded(data));
    await renderMap();

    expect(screen.getByTestId('heat-map-legend')).toBeTruthy();
    expect(nothingHereYet()).toBeNull();

    fireEvent.press(screen.getByRole('button', { name: `Close the ${data.layer.label} note` }));

    expect(screen.queryByTestId('heat-map-legend')).toBeNull();
    expect(nothingHereYet()).toBeTruthy();
  });

  it('makes way again when the layer is picked again', async () => {
    const data = communityActivity();
    useMapSessionStore.getState().setActiveLayer('community-activity');
    mockHeat.mockReturnValue(loaded(data));
    await renderMap();
    fireEvent.press(screen.getByRole('button', { name: `Close the ${data.layer.label} note` }));

    fireEvent.press(screen.getByRole('button', { name: 'Choose a map layer' }));
    fireEvent.press(screen.getByTestId('layer-community-activity'));

    expect(screen.getByTestId('heat-map-legend')).toBeTruthy();
    expect(nothingHereYet()).toBeNull();
  });

  it("stays off the notice that takes a legend's place", async () => {
    useMapSessionStore.getState().setActiveLayer('housing-price');
    mockHeat.mockReturnValue({ data: undefined, isError: false, error: null, needsCountry: true });
    await renderMap();

    expect(screen.getByTestId('heat-layer-notice')).toBeTruthy();
    expect(nothingHereYet()).toBeNull();

    fireEvent.press(screen.getByRole('button', { name: 'Close this note' }));

    expect(screen.queryByTestId('heat-layer-notice')).toBeNull();
    expect(nothingHereYet()).toBeTruthy();
  });

  it('shows while a layer is still loading, so the map is never left with neither', async () => {
    useMapSessionStore.getState().setActiveLayer('community-activity');
    await renderMap();

    expect(screen.queryByTestId('heat-map-legend')).toBeNull();
    expect(nothingHereYet()).toBeTruthy();
  });
});
