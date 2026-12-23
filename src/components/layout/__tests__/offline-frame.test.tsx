/**
 * The app-wide offline notice (VI-086; owner's decision 17 Dec 2026).
 *
 * Home showed its cached feed offline and said nothing. A bar at the foot of
 * every screen now says so while the connection store reads offline. These hold
 * what makes it safe to wrap the whole app: no double inset, no remount, and the
 * root layout really mounts it.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { SafeAreaInsetsContext, SafeAreaProvider, type EdgeInsets } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { OFFLINE_MESSAGE, OfflineFrame } from '../OfflineFrame';

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 24, left: 0, right: 0, bottom: 34 },
};

let mounts = 0;

/** A screen: says the insets it is given, and counts its mounts. */
function Screen() {
  const insets = React.useContext(SafeAreaInsetsContext) as EdgeInsets;
  React.useEffect(() => {
    mounts += 1;
  }, []);
  return <Text testID="screen-insets">{`${insets.top} ${insets.bottom}`}</Text>;
}

function renderFrame() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <OfflineFrame>
          <Screen />
        </OfflineFrame>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const setOnline = (isOnline: boolean) =>
  act(() => {
    useConnectivityStore.getState().setFromDevice(isOnline);
  });

describe('the offline bar (VI-086)', () => {
  beforeEach(() => {
    mounts = 0;
    useConnectivityStore.setState({ isOnline: true, source: 'assumed' });
  });

  it('draws nothing while online, and leaves the insets alone', () => {
    renderFrame();
    expect(screen.queryByTestId('offline-banner')).toBeNull();
    expect(screen.getByTestId('screen-insets').props.children).toBe('24 34');
  });

  it('says the app is offline, out loud as well as on screen', () => {
    renderFrame();
    setOnline(false);
    const bar = screen.getByTestId('offline-banner');
    expect(screen.getByText(OFFLINE_MESSAGE)).toBeTruthy();
    expect(bar.props.accessibilityLabel).toBe(OFFLINE_MESSAGE);
    expect(bar.props.accessibilityLiveRegion).toBe('polite');
  });

  it('takes the bottom inset itself, so the screen above does not pad twice', () => {
    renderFrame();
    setOnline(false);
    expect(screen.getByTestId('screen-insets').props.children).toBe('24 0');
    const style = screen.getByTestId('offline-banner').props.style as { paddingBottom: number };
    expect(style.paddingBottom).toBe(8 + 34);
  });

  it('never remounts the screens as the connection comes and goes', () => {
    renderFrame();
    setOnline(false);
    setOnline(true);
    setOnline(false);
    expect(mounts).toBe(1);
    setOnline(true);
    expect(screen.queryByTestId('offline-banner')).toBeNull();
    expect(screen.getByTestId('screen-insets').props.children).toBe('24 34');
  });

  it('wraps every screen: the root layout mounts it around the navigator', () => {
    const layout = fs.readFileSync(path.join(process.cwd(), 'src', 'app', '_layout.tsx'), 'utf8');
    expect(layout).toMatch(/<OfflineFrame>\s*<AgreementGate>\{children\}<\/AgreementGate>\s*<\/OfflineFrame>/);
    // `children` there is the root Stack.
    expect(layout).toMatch(/<AppContainer>\s*<Stack\b/);
  });
});
