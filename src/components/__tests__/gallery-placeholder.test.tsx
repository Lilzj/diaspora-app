/**
 * What a listing's gallery says with no photograph on it (13 Dec 2026): none
 * were posted, they are on their way, or they did not load. Only the last
 * offers to try again.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '@/design-system';
import { GalleryPlaceholder } from '../GalleryPlaceholder';

const STYLE = { width: 320, height: 240 };

function show(state: 'none' | 'loading' | 'failed', onRetry = jest.fn()) {
  render(
    <ThemeProvider>
      <GalleryPlaceholder state={state} noun="property" onRetry={onRetry} style={STYLE} />
    </ThemeProvider>
  );
  return onRetry;
}

describe('GalleryPlaceholder', () => {
  it('says the listing has no photos only when it has none', () => {
    show('none');

    expect(screen.getByText('No photos of this property')).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
  });

  it('says the photos are loading while they are', () => {
    show('loading');

    expect(screen.getByText('Loading photos…')).toBeTruthy();
    expect(screen.queryByText(/No photos/)).toBeNull();
  });

  it('says the photos did not load, and tries again when asked', () => {
    const onRetry = show('failed');

    expect(screen.getByText('Photos did not load')).toBeTruthy();
    expect(screen.queryByText(/No photos/)).toBeNull();

    fireEvent.press(screen.getByText('Try again'));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
