/**
 * A tour's step is drawn only where it belongs (visual audit VI-083, Wave 3j,
 * 14 Dec 2026).
 *
 * Discover's Marketplace, Jobs and Housing tours point at the same three
 * targets and tell themselves apart only by the tab their entry route names.
 * The overlay compared a step's own `route`, and none of their steps has one,
 * so a tour was drawn over whichever tab was showing: the audit found the
 * Housing tour's "Accommodation Listings" over Marketplace and over Guides,
 * spotlighting where the housing results had been. Discover keeps its tab in
 * its own state, so it now publishes it for the tour to read, and a tour that
 * starts opens its own tab.
 *
 * Two faults lived beside it. A step whose route carried a query
 * (`/community-life/events?tab=directory`) could never match a pathname, so it
 * was never drawn. And the app stayed hidden from a screen reader for as long
 * as a tour was active, drawn or not.
 */
import React from 'react';
import { Text } from 'react-native';
import { act, render, renderHook, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { usePathname } from 'expo-router';
import { ThemeProvider } from '@/design-system';
import { FEATURE_TOURS } from '@/config/featureRegistry';
import { useExploreStore } from '@/store/explore';
import { useDiscoverSearch } from '@/components/screens/discover/useDiscoverSearch';
import type { TourId } from '@/types/explore';

import { TourProvider } from '../TourProvider';
import { isAtPlace, placeOf, stepPlace } from '../tour-place';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  usePathname: jest.fn(() => '/discover'),
  useLocalSearchParams: jest.fn(() => ({})),
  useSegments: jest.fn(() => []),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const tour = (id: TourId) => {
  const found = FEATURE_TOURS.find((entry) => entry.id === id);
  if (!found) throw new Error(`No tour ${id}`);
  return found;
};

describe('where a step belongs', () => {
  it('reads a route as a path without its groups, and the tab it names', () => {
    expect(placeOf('/(tabs)/discover?tab=Housing')).toEqual({ path: '/discover', tab: 'Housing' });
    expect(placeOf('/(tabs)')).toEqual({ path: '/', tab: null });
    expect(placeOf('/community-life/events?tab=directory')).toEqual({
      path: '/community-life/events',
      tab: 'directory',
    });
    expect(placeOf('/settings')).toEqual({ path: '/settings', tab: null });
  });

  it('takes a step’s own route, else the nearest before it, else the tour’s entry', () => {
    expect(stepPlace(tour('housing'), 0)).toEqual({ path: '/discover', tab: 'Housing' });
    expect(stepPlace(tour('jobs'), 2)).toEqual({ path: '/discover', tab: 'Jobs' });
    expect(stepPlace(tour('trust'), 0)).toEqual({ path: '/profile/trust-center', tab: null });
    expect(stepPlace(tour('trust'), 2)).toEqual({ path: '/settings', tab: null });
    expect(stepPlace(tour('community-life'), 1)).toEqual({ path: '/community-life/events', tab: 'directory' });
    expect(stepPlace(tour('app'), 3)).toEqual({ path: '/', tab: null });
  });

  it('places every step of every tour on a path', () => {
    const places = FEATURE_TOURS.flatMap((entry) => entry.steps.map((_, index) => stepPlace(entry, index)));
    // A walk that read no tour would pass the next line.
    expect(places.length).toBeGreaterThanOrEqual(20);
    expect(places.filter((place) => !place.path.startsWith('/'))).toEqual([]);
  });

  it('is at a place on its path or below it, and on its tab where the screen says which', () => {
    const housing = { path: '/discover', tab: 'Housing' };
    expect(isAtPlace(housing, '/discover', { path: '/discover', tab: 'Housing' })).toBe(true);
    expect(isAtPlace(housing, '/discover', { path: '/discover', tab: 'Marketplace' })).toBe(false);
    expect(isAtPlace(housing, '/wallet', { path: '/discover', tab: 'Housing' })).toBe(false);
    expect(isAtPlace(housing, '/discover-more', null)).toBe(false);
    // Another screen's tab says nothing about this one.
    expect(isAtPlace({ path: '/community-life/events', tab: 'directory' }, '/community-life/events', { path: '/discover', tab: 'Jobs' })).toBe(true);
    expect(isAtPlace({ path: '/settings', tab: null }, '/settings/notifications', null)).toBe(true);
    // The app tour's targets are the tab bar, on every screen.
    expect(isAtPlace({ path: '/', tab: null }, '/wallet', null)).toBe(true);
  });
});

describe('Discover', () => {
  afterEach(() => {
    act(() => {
      useExploreStore.setState({ activeTour: null, currentStepIndex: 0, screenTab: null });
    });
  });

  it('publishes the tab it shows, and opens the tab of a tour that starts', () => {
    // The member is on Providers. The Jobs tour's route names Jobs, but a route
    // whose `tab` equals its last one changes nothing, so the tour opens the tab.
    const { result } = renderHook(() => useDiscoverSearch());
    expect(useExploreStore.getState().screenTab).toEqual({ path: '/discover', tab: 'Providers' });

    act(() => {
      useExploreStore.setState({ activeTour: 'jobs', currentStepIndex: 0 });
    });
    expect(result.current.activeTab).toBe('Jobs');
    expect(useExploreStore.getState().screenTab).toEqual({ path: '/discover', tab: 'Jobs' });
  });

  it('publishes nothing once it is gone', () => {
    const { unmount } = renderHook(() => useDiscoverSearch());
    unmount();

    expect(useExploreStore.getState().screenTab).toBeNull();
  });
});

describe('the overlay', () => {
  function showTour(at: { pathname: string; tab: string | null }) {
    (usePathname as jest.Mock).mockReturnValue(at.pathname);
    useExploreStore.setState({
      activeTour: 'housing',
      currentStepIndex: 0,
      screenTab: at.tab ? { path: '/discover', tab: at.tab } : null,
    });
    return render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <TourProvider>
            <Text>The screen underneath</Text>
          </TourProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    );
  }

  afterEach(() => {
    act(() => {
      useExploreStore.setState({ activeTour: null, currentStepIndex: 0, screenTab: null });
    });
  });

  it('draws the Housing tour on the Housing tab, and hides the screen under it from a screen reader', () => {
    showTour({ pathname: '/discover', tab: 'Housing' });

    expect(screen.getByText('Accommodation Listings')).toBeTruthy();
    expect(screen.queryByText('The screen underneath')).toBeNull();
    expect(screen.getByText('The screen underneath', { includeHiddenElements: true })).toBeTruthy();
  });

  it.each(['Marketplace', 'Guides'])('does not draw it over %s, and leaves that tab readable', (tab) => {
    showTour({ pathname: '/discover', tab });

    expect(screen.queryByText('Accommodation Listings')).toBeNull();
    expect(screen.getByText('The screen underneath')).toBeTruthy();
  });

  it('does not draw it on another screen, though its steps name no route', () => {
    showTour({ pathname: '/wallet', tab: 'Housing' });

    expect(screen.queryByText('Accommodation Listings')).toBeNull();
    expect(screen.getByText('The screen underneath')).toBeTruthy();
  });

  it('comes back when the member returns to the tab, at the step they left', () => {
    showTour({ pathname: '/discover', tab: 'Marketplace' });
    expect(screen.queryByText('Accommodation Listings')).toBeNull();

    act(() => {
      useExploreStore.setState({ screenTab: { path: '/discover', tab: 'Housing' } });
    });
    expect(screen.getByText('Accommodation Listings')).toBeTruthy();
  });
});
