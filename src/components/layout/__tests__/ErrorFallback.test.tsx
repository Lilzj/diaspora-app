/**
 * A screen that fails to draw is replaced by its fallback while the layout around
 * it stays; anything else that fails replaces the app with one fallback.
 *
 * Rendered through Expo Router itself (`renderRouter`), so this holds the
 * mechanism the root layout relies on — `unstable_settings.screenErrorBoundary`
 * on a layout, and a layout's exported `ErrorBoundary` — and not only the two
 * components. If an Expo Router upgrade changes either, this fails.
 */
import React from 'react';
import { Text, View } from 'react-native';
import { router, Slot, Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { AppErrorFallback, ScreenErrorFallback } from '../ErrorFallback';

// `jest.setup.js` mocks expo-router for every suite: elsewhere navigation is
// asserted by call. Here the subject is Expo Router's own boundary mechanism, so
// the routes are real, and so is the `router` the fallbacks navigate with.
jest.unmock('expo-router');

let failing = true;
function Fragile() {
  if (failing) throw new Error('A value this screen could not draw');
  return <Text>Drawn after all</Text>;
}

/**
 * Stands in for the root layout: a stack, as the app's is, so there is history to
 * go back through, and something beside it that must outlive the failing screen.
 */
function Frame() {
  return (
    <View style={{ flex: 1 }}>
      <Text>The tab bar</Text>
      <Stack screenOptions={{ headerShown: false }} />
    </View>
  );
}

const screens = {
  _layout: { default: Frame, unstable_settings: { screenErrorBoundary: ScreenErrorFallback } },
  '(tabs)/index': () => <Text>Home</Text>,
  fragile: Fragile,
};

let consoleError: jest.SpyInstance;
beforeEach(() => {
  failing = true;
  // React reports every error a boundary catches, and so does the fallback.
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => consoleError.mockRestore());

describe('a screen that fails to draw', () => {
  it('is replaced by its fallback, and the layout around it stays', async () => {
    await renderRouter(screens, { initialUrl: '/fragile' });

    expect(screen.getByText('This screen stopped working')).toBeTruthy();
    expect(screen.getByText('The tab bar')).toBeTruthy();
    expect(consoleError).toHaveBeenCalledWith(
      '[ErrorBoundary] A screen failed to draw:',
      expect.objectContaining({ message: 'A value this screen could not draw' })
    );
  });

  it('draws again on "Try again"', async () => {
    await renderRouter(screens, { initialUrl: '/fragile' });

    failing = false;
    await act(async () => {
      fireEvent.press(screen.getByText('Try again'));
    });

    expect(screen.getByText('Drawn after all')).toBeTruthy();
    expect(screen.queryByText('This screen stopped working')).toBeNull();
  });

  it('goes back to the screen before it', async () => {
    await renderRouter(screens, { initialUrl: '/' });
    act(() => router.push('/fragile'));

    expect(screen.getByText('Something went wrong while showing it. Try again, or go back.')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByText('Go back'));
    });

    expect(screen.getByText('Home')).toBeTruthy();
  });

  // Opened straight from a link, the screen fails during the app's first render,
  // when Expo Router's imperative router still throws if asked anything.
  it('at launch, with nothing behind it, offers the home screen', async () => {
    await renderRouter(screens, { initialUrl: '/fragile' });

    expect(screen.queryByText('Go back')).toBeNull();
    await act(async () => {
      fireEvent.press(screen.getByText('Go to the home screen'));
    });

    expect(screen.getByText('Home')).toBeTruthy();
  });
});

describe('a failure outside any screen', () => {
  let layoutFailing = true;
  function FragileFrame() {
    if (layoutFailing) throw new Error('A provider could not start');
    return <Slot />;
  }
  const app = {
    _layout: { default: FragileFrame, ErrorBoundary: AppErrorFallback },
    index: () => <Text>Home</Text>,
  };

  beforeEach(() => {
    layoutFailing = true;
  });

  it('replaces the app with one fallback that needs no provider', async () => {
    await renderRouter(app, { initialUrl: '/' });

    expect(screen.getByText('Diaspora stopped working')).toBeTruthy();
    expect(screen.queryByText('Home')).toBeNull();
    expect(consoleError).toHaveBeenCalledWith(
      '[ErrorBoundary] The app failed to draw:',
      expect.objectContaining({ message: 'A provider could not start' })
    );
  });

  it('starts the app again on "Try again"', async () => {
    await renderRouter(app, { initialUrl: '/' });

    layoutFailing = false;
    await act(async () => {
      fireEvent.press(screen.getByText('Try again'));
    });

    expect(screen.getByText('Home')).toBeTruthy();
  });
});
