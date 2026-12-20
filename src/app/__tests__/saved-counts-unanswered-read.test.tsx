/**
 * "0 saved" is a count, and only a list that answered gives one — 20 Dec 2026.
 *
 * The Saved screen drew "0 saved" on every kind while its two lists were being
 * read, and went on drawing it under "We could not load your saved items." when
 * they could not be (`docs/audits/held-reads-audit.md`, a local file).
 *
 * The real store and hook run against the real API client.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { useAuthStore } from '@/store/auth';
import { useSavedStore } from '@/store/saved';
import SavedScreen from '../saved/index';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads the whole screen through real hooks; it can take
// longer than the default five seconds on a cold run.
jest.setTimeout(30000);

const BOOKMARKS_URL = '/bookmarks';
const GUIDES_URL = '/guides/bookmarked';

/** The kinds always listed, less Guides: their counts come from the bookmarks. */
const BOOKMARKED_KINDS = 5;
/** A reply that never comes: the read stays in flight. */
const never = () => new Promise<never>(() => undefined);

let mock: MockAdapter;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  setOnline(true);
  // `status` as well: an unknown status starts the keystore restore on the first
  // request, which finds no session and signs the member out mid-test.
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: 'member-1', accountState: 'DiasporaVerified' } as never,
  });
  useSavedStore.setState({
    savedItems: new Map(),
    bookmarkIds: new Map(),
    isLoading: false,
    isLoaded: false,
    error: null,
  });
});

afterEach(() => {
  mock.restore();
  setOnline(true);
});

function setOnline(online: boolean) {
  useConnectivityStore.setState({ isOnline: online, source: online ? 'assumed' : 'observed', lastSuccessAt: null });
  onlineManager.setOnline(online);
}

function renderSaved() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } });

  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <SavedScreen />
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

it('says the saved items could not be loaded, counts nothing, and offers Try again', async () => {
  mock.onGet(BOOKMARKS_URL).networkError();
  mock.onGet(GUIDES_URL).networkError();
  renderSaved();

  expect(await screen.findByText('We could not load your saved items.')).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('Try again')).toBeTruthy());
  expect(screen.queryByText(/\bsaved$/)).toBeNull();
  // The kinds are still there to open; only their counts are missing.
  expect(screen.getByText('Guides')).toBeTruthy();

  // Try again reads both again, and an answer is counted, nothing included.
  mock.onGet(BOOKMARKS_URL).reply(200, { data: [] });
  mock.onGet(GUIDES_URL).reply(200, { data: [] });
  fireEvent.press(screen.getByText('Try again'));

  await waitFor(() => expect(screen.getAllByText('0 saved')).toHaveLength(BOOKMARKED_KINDS + 1));
  expect(screen.queryByText('We could not load your saved items.')).toBeNull();
});

it('counts nothing while the lists are still being read', async () => {
  mock.onGet(BOOKMARKS_URL).reply(never);
  mock.onGet(GUIDES_URL).reply(never);
  renderSaved();

  await waitFor(() => expect(mock.history.get.some((request) => request.url === BOOKMARKS_URL)).toBe(true));
  expect(screen.getByText('Guides')).toBeTruthy();
  expect(screen.queryByText(/\bsaved$/)).toBeNull();
});

it('counts the kinds whose list answered, and not those whose list failed', async () => {
  mock.onGet(BOOKMARKS_URL).reply(200, { data: [] });
  mock.onGet(GUIDES_URL).networkError();
  renderSaved();

  expect(await screen.findByText('We could not load your saved guides.')).toBeTruthy();
  await waitFor(() => expect(screen.getAllByText('0 saved')).toHaveLength(BOOKMARKED_KINDS));
  expect(screen.getByLabelText('Guides')).toBeTruthy();
});
