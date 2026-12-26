/**
 * The location sheet's two controls can both be read — 25 Dec 2026.
 *
 * "Use GPS location" got what the "Travel mode" panel beside it left over, on one
 * line, so a phone 360 px wide showed "Use GPS …". Both start from their own words
 * now, and have a line each when the row does not hold them both.
 *
 * That costs a line, and the lists below had little room as it was: with the
 * keyboard up on a small phone, none. So the sheet scrolls as one.
 *
 * Nothing here lays anything out. These hold what makes the layout engine do it;
 * what it comes to was measured on an Android 15 emulator.
 */
import React from 'react';
import { ActivityIndicator, ScrollView, StyleSheet } from 'react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { NotificationProvider } from '@/providers/notification-provider';
import { useLocationStore } from '@/store/location';
import { GlobalLocationSelector } from '../GlobalLocationSelector';

jest.mock('@/hooks/saved-places', () => ({
  useSavedPlaces: () => ({ places: [], byLabel: {}, isLoading: false, isError: false, refetch: jest.fn() }),
  useSavePlace: () => ({ save: jest.fn(), forget: jest.fn(), pendingLabel: null, isError: false }),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const classesOf = (node: { props: { className?: string } }) => (node.props.className ?? '').split(/\s+/);

/** The view that holds this one. */
function holderOf(node: ReactTestInstance): ReactTestInstance {
  let holder = node.parent;
  while (holder && typeof holder.type !== 'string') holder = holder.parent;
  return holder!;
}

const gps = () => screen.getByRole('button', { name: 'Use GPS location' });
/** The panel that the switch and its words are in. */
const panel = () => holderOf(screen.getByRole('switch', { name: 'Travel mode' }));

describe('the location sheet', () => {
  /** The phone looks, and has not answered yet. */
  const detectLocation = jest.fn(() => new Promise<null>(() => {}));
  const { detectLocation: real } = useLocationStore.getState();

  beforeEach(async () => {
    detectLocation.mockClear();
    useLocationStore.setState({ detectLocation });
    render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider initialPreference="light">
          <NotificationProvider>
            <GlobalLocationSelector visible onClose={() => {}} />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>,
    );
    // The theme reads what the member chose.
    await act(async () => {});
  });

  afterAll(() => useLocationStore.setState({ detectLocation: real }));

  it('gives its two controls a line each when the row does not hold them both', () => {
    expect(holderOf(gps())).toBe(holderOf(panel()));
    expect(classesOf(holderOf(gps()))).toEqual(expect.arrayContaining(['flex-row', 'flex-wrap']));

    for (const control of [gps(), panel()]) {
      // It starts from its own words, and grows into what is left of its line.
      expect(classesOf(control)).toContain('grow');
      // `flex-1` would start from nothing, and take whatever the other one leaves.
      expect(classesOf(control)).not.toContain('flex-1');
      expect(classesOf(control)).not.toContain('w-full');
    }

    // With a button's own `px-6` they would need 443 px, and phones 411 px wide have shown them in one row.
    expect(classesOf(gps())).toContain('px-3');
    expect(classesOf(gps())).not.toContain('px-6');
  });

  it('lets their words go on to a second line, and grows with them', () => {
    expect(screen.getByText('Use GPS location').props.numberOfLines).toBeUndefined();
    expect(classesOf(gps())).toEqual(expect.arrayContaining(['h-auto', 'min-h-12']));

    // The words give way, not the switch beside them.
    const words = screen.getByText('Travel mode');
    expect(classesOf(words)).toContain('shrink');
    expect(classesOf(holderOf(words))).toContain('shrink');
    expect(classesOf(panel())).toContain('min-h-12');
    expect(classesOf(panel())).not.toContain('h-12');
  });

  it('keeps them where they are while the phone looks for the location', () => {
    fireEvent.press(gps());

    expect(detectLocation).toHaveBeenCalledWith({ prompt: true });
    expect(gps().props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    expect(gps().findAllByType(ActivityIndicator)).toHaveLength(1);
    // Out of sight, and still taking its room. Without it the button is as wide as the
    // spinner, the row holds them both again, and the panel jumps up beside it.
    expect(StyleSheet.flatten(holderOf(screen.getByText('Use GPS location')).props.style)).toMatchObject({ opacity: 0 });
  });

  it('scrolls as one, so that no part of it is left without room', () => {
    const scrolls = screen.UNSAFE_getAllByType(ScrollView);
    expect(scrolls).toHaveLength(1);

    const inside = within(scrolls[0]);
    expect(inside.getByRole('button', { name: 'Use GPS location' })).toBeTruthy();
    expect(inside.getByLabelText('Location search input')).toBeTruthy();
    expect(inside.getByText('Saved Locations')).toBeTruthy();
    // One press picks a place while the keyboard is up. The lists' own scroll views spent the first on closing it.
    expect(scrolls[0].props.keyboardShouldPersistTaps).toBe('handled');
  });

  it('gives the room of the active location to the results while somebody searches', () => {
    const active = 'Active Discovery Location';
    const field = screen.getByLabelText('Location search input');
    expect(screen.getByText(active)).toBeTruthy();

    fireEvent.changeText(field, 'Acc');
    expect(screen.queryByText(active)).toBeNull();
    // "or use your GPS location above", say the words for a search that did not go through.
    expect(gps()).toBeTruthy();
    expect(panel()).toBeTruthy();

    fireEvent.changeText(field, '');
    expect(screen.getByText(active)).toBeTruthy();
  });
});
