/**
 * The gallery says when it has nothing to show, and counts the photograph on
 * screen (visual audit VI-043, Wave 3j, 14 Dec 2026).
 *
 * Opened without photographs it was a black screen reading "1 of 0", with no
 * way to tell what had gone wrong. Nothing in the app opens it with none, but
 * it is reached by a link, and a link can. Its count was also written once,
 * from the link: it said "1 of 3" whichever photograph was showing, and
 * "NaN of 3" for an index that was not a number.
 */
import React from 'react';
import { Dimensions, FlatList } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { ThemeProvider } from '@/design-system';

import GalleryScreen from '../gallery';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function open(params: Record<string, string>) {
  (useLocalSearchParams as jest.Mock).mockReturnValue(params);
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <GalleryScreen />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

describe('the gallery with nothing to show', () => {
  it.each([
    ['no photographs named', {}],
    ['an empty list', { images: '', index: '0' }],
    ['only commas', { images: ' , ,', index: '0' }],
  ])('says so, rather than "1 of 0": %s', (_case, params) => {
    open(params);

    expect(screen.getByText('No photos to show')).toBeTruthy();
    expect(screen.queryByText(/ of /)).toBeNull();
    // The header's back is the way out: a stack screen's, not the viewer's floating one.
    expect(screen.getByRole('header', { name: 'Photos' })).toBeTruthy();
  });
});

describe('the count', () => {
  it('counts only the photographs named, not the blanks between commas', () => {
    open({ images: 'a.jpg,,b.jpg', index: '0' });

    expect(screen.getByText('1 of 2')).toBeTruthy();
  });

  it.each([
    ['the photograph asked for', '1', '2 of 3'],
    ['the first, for an index that is not a number', 'abc', '1 of 3'],
    ['the last, for an index past the end', '9', '3 of 3'],
    ['the first, for a negative index', '-2', '1 of 3'],
  ])('opens on %s', (_case, index, count) => {
    open({ images: 'a.jpg,b.jpg,c.jpg', index });

    expect(screen.getByText(count)).toBeTruthy();
  });

  it('follows the photograph on screen as the member pages', () => {
    open({ images: 'a.jpg,b.jpg,c.jpg', index: '0' });
    const { width } = Dimensions.get('window');

    fireEvent(screen.UNSAFE_getByType(FlatList), 'momentumScrollEnd', {
      nativeEvent: { contentOffset: { x: width * 2, y: 0 } },
    });
    expect(screen.getByText('3 of 3')).toBeTruthy();

    fireEvent(screen.UNSAFE_getByType(FlatList), 'momentumScrollEnd', {
      nativeEvent: { contentOffset: { x: width, y: 0 } },
    });
    expect(screen.getByText('2 of 3')).toBeTruthy();
  });
});
