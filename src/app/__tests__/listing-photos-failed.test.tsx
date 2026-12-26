/**
 * A listing's gallery when its photographs' links cannot be minted (13 Dec 2026).
 *
 * On a release build just after sign-in, a home with three photographs said "No
 * photos of this property": every `POST /media/{id}/signed-url` failed, and the
 * page dropped each failure and showed an empty gallery. Publishing requires a
 * photograph, so on a published listing that sentence was almost always false.
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import MockAdapter from 'axios-mock-adapter';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { ThemeProvider } from '@/design-system';
import { apiClient } from '@/lib/transport/apiClient';
import { filesUnder } from '@/lib/__tests__/support/screen-files';
import { withoutComments } from '@/lib/__tests__/support/source-text';

/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs') as { readFileSync(p: string, e: string): string };
const path = require('path') as { join(...s: string[]): string; relative(from: string, to: string): string };

/** "3 bedroom duplex for rent", as the server sent it on 14 Oct 2026, with three photographs. */
const LIVE = require('./fixtures-housing-detail-live.json') as { data: Record<string, unknown> };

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
}

describe("a listing whose photographs' links do not load", () => {
  let api: MockAdapter;
  let linksLoad: boolean;

  // Its own handlers, in order: a mock adapter answers from the first that matches.
  function answer(listing: Record<string, unknown>) {
    api.onGet(/\/housing\/listings\/[^/]+$/).reply(200, { ...LIVE, data: listing });
    api
      .onPost(/\/media\/[^/]+\/signed-url$/)
      .reply(() => (linksLoad ? [200, { data: { url: 'https://media.example/photo?sig=1' } }] : [503]));
    api.onGet(/\/financial\/currencies$/).reply(200, { data: [] });
    api.onAny().reply(200, { data: { items: [] } });
  }

  beforeEach(() => {
    api = new MockAdapter(apiClient);
    linksLoad = false;
  });
  afterEach(() => api.restore());

  it('says they did not load, not that there are none, and loads them on Try again', async () => {
    answer(LIVE.data);
    renderHome();

    await waitFor(() => expect(screen.getByText('Photos did not load')).toBeTruthy(), { timeout: 20000 });
    expect(screen.queryByText('No photos of this property')).toBeNull();

    linksLoad = true;
    fireEvent.press(screen.getByText('Try again'));

    // Loading, then the photographs: both placeholders must go, not only the first.
    await waitFor(
      () => {
        expect(screen.queryByText('Photos did not load')).not.toBeOnTheScreen();
        expect(screen.queryByText('Loading photos…')).not.toBeOnTheScreen();
      },
      { timeout: 20000 }
    );
    expect(screen.queryByText('No photos of this property')).toBeNull();
  }, 45000);

  it('still says so when the listing has no photographs', async () => {
    answer({ ...LIVE.data, media: [], coverImage: null });
    renderHome();

    await waitFor(() => expect(screen.getByText('No photos of this property')).toBeTruthy(), { timeout: 20000 });
    expect(screen.queryByText('Try again')).toBeNull();
  }, 45000);
});

describe('signed photograph links', () => {
  const APP = path.join(process.cwd(), 'src', 'app');
  const SCREENS = filesUnder(APP);
  const minting = SCREENS.filter((file) => withoutComments(fs.readFileSync(file, 'utf8')).includes('createSignedUrl('));

  it('are minted by useSignedPhotos, never by a screen catching its own failures', () => {
    // A sweep that read nothing would pass.
    expect(SCREENS.length).toBeGreaterThanOrEqual(250);
    expect(minting.map((file) => path.relative(APP, file))).toEqual([]);
  });

  it("give the marketplace item the gallery's three answers", () => {
    const item = withoutComments(fs.readFileSync(path.join(APP, 'marketplace', '[id].tsx'), 'utf8'));

    expect(item).toContain('useSignedPhotos(marketplaceMediaIds(listing), refreshNonce)');
    expect(item).toContain('<GalleryPlaceholder state={galleryState} noun={noun} onRetry={retryGallery}');
  });
});
