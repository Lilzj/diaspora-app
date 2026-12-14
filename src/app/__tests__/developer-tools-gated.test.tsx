/**
 * The map's diagnostics and the creator gap register open only where the
 * simulated features do (visual audit VI-047, Wave 3j, 14 Dec 2026).
 *
 * Both are tools for the people building Diaspora: which map provider answers,
 * which backend contract is missing, and what each would take. Both rendered in
 * every build. Maps settings offered "Map diagnostics" to every member, and the
 * register, reached by a link, drew its header and nothing else ("18 creator
 * capabilities with no contract behind them"): the "not available" state it was
 * meant to draw named the `profile` gap, which is connected, so it drew nothing.
 *
 * They now follow the one switch in `config/gap-preview.ts`, as the analytics
 * and community registers already did. Jest runs as a development build, so a
 * member's build is the switch turned off here.
 */
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { areMapsGapsEnabled } from '@/config/maps-gaps';
import { areCreatorGapsEnabled } from '@/config/creator-gaps';

import MapIntegrationScreen from '../settings/integrations/maps';
import MapDiagnosticsScreen from '../map/diagnostics';
import CreatorGapRegisterScreen from '../creator/gaps';

jest.mock('@/config/maps-gaps', () => ({
  ...jest.requireActual('@/config/maps-gaps'),
  areMapsGapsEnabled: jest.fn(),
}));

jest.mock('@/config/creator-gaps', () => ({
  ...jest.requireActual('@/config/creator-gaps'),
  areCreatorGapsEnabled: jest.fn(),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function show(element: React.ReactElement) {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>{element}</ThemeProvider>
    </SafeAreaProvider>
  );
}

function asBuild(developer: boolean) {
  (areMapsGapsEnabled as jest.Mock).mockReturnValue(developer);
  (areCreatorGapsEnabled as jest.Mock).mockReturnValue(developer);
}

describe("in a member's build", () => {
  beforeEach(() => asBuild(false));

  it('Maps settings offers no diagnostics', () => {
    show(<MapIntegrationScreen />);

    expect(screen.getByText('Location settings')).toBeTruthy();
    expect(screen.queryByText('Map diagnostics')).toBeNull();
  });

  it('the diagnostics say what they are, and show none of it', () => {
    show(<MapDiagnosticsScreen />);

    expect(screen.getByText('Only in development builds')).toBeTruthy();
    expect(screen.queryByText(/^Backend \(\d+\)$/)).toBeNull();
    expect(screen.queryByText('Map diagnostics')).toBeNull();
  });

  it('the gap register says what it is, and draws no register', () => {
    show(<CreatorGapRegisterScreen />);

    expect(screen.getByText('Only in development builds')).toBeTruthy();
    expect(screen.queryByText(/no contract behind them/)).toBeNull();
    expect(screen.queryByText('Backend gap register')).toBeNull();
  });
});

describe('in a development build', () => {
  beforeEach(() => asBuild(true));

  it('Maps settings offers the diagnostics', () => {
    show(<MapIntegrationScreen />);

    expect(screen.getByText('Map diagnostics')).toBeTruthy();
  });

  it('the diagnostics show the registers', () => {
    show(<MapDiagnosticsScreen />);

    expect(screen.getByText(/^Backend \(\d+\)$/)).toBeTruthy();
    expect(screen.queryByText('Only in development builds')).toBeNull();
  });

  it('the gap register lists the gaps', () => {
    show(<CreatorGapRegisterScreen />);

    expect(screen.getByText(/creator capabilities with no contract behind them/)).toBeTruthy();
    expect(screen.queryByText('Only in development builds')).toBeNull();
  });
});
