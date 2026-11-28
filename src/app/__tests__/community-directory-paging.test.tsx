/**
 * The community directory past its first page (28 Nov 2026).
 *
 * The directory read one page of 30 communities and stopped. Its list set
 * `onEndReachedThreshold` and no `onEndReached`, so a member with more than 30
 * communities to browse never saw the 31st. It now draws a FlashList that reads
 * the next page as the member nears the end. These tests render the screen
 * against the network, and reach the end the way the list does: through the
 * `onEndReached` it hands the FlashList.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { ThemeProvider } from '@/design-system';
import { apiClient } from '@/lib/transport/apiClient';
import { useCommunityContextStore } from '@/store/community-context';
import CommunityDiscoveryScreen from '@/app/community/index';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

let mock: MockAdapter;
let client: QueryClient;

beforeEach(() => {
  // The directory retries a failed page once; `retryDelay: 0` keeps that from
  // costing each failure here a second.
  client = new QueryClient({
    defaultOptions: { queries: { gcTime: 0, retryDelay: 0 }, mutations: { gcTime: 0 } },
  });
  mock = new MockAdapter(apiClient, { delayResponse: 0 });
  useCommunityContextStore.getState().reset();
});

afterEach(() => {
  client.clear();
  mock.restore();
});

/** One directory row, as the route sends it, with a logo so its photograph can be checked. */
function entry(n: number) {
  return {
    community: {
      id: `community-${n}`,
      slug: `community-${n}`,
      name: `Community ${n}`,
      type: 'NationalDiaspora',
      status: 'Active',
      visibility: 'Public',
      identity: { logoMediaId: `logo-${n}` },
    },
    membershipState: 'None',
    isPrimary: false,
  };
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

function page(from: number, to: number, nextCursor: string | null) {
  return { data: { items: range(from, to).map((n) => entry(n)), nextCursor, hasMore: nextCursor !== null } };
}

type Answer = [number, unknown];

/**
 * Answers the directory's reads with `answer`. The community context behind the
 * screen reads the same route for its lookup, with a larger limit, and gets an
 * empty page; the suggestions are empty too.
 */
function serveDirectory(answer: (params: Record<string, unknown>) => Answer) {
  mock.onGet('/communities').reply((config) =>
    config.params?.limit === 30
      ? answer(config.params as Record<string, unknown>)
      : [200, { data: { items: [], nextCursor: null, hasMore: false } }]
  );
  mock.onGet('/recommendations/communities').reply(200, { data: { items: [] } });
}

/** The parameters of each of the directory's own reads, in order. */
const directoryReads = () =>
  mock.history.get
    .filter((request) => request.url === '/communities' && request.params?.limit === 30)
    .map((request) => request.params as Record<string, unknown>);

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

function renderScreen() {
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <CommunityDiscoveryScreen />
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

/** The end of the list, reached the way the list reaches it. */
async function reachTheEnd() {
  const list = screen.UNSAFE_getByType(FlashList);
  const onEndReached = list.props.onEndReached as (() => void) | undefined;
  await act(async () => {
    onEndReached?.();
    await settle();
  });
}

describe('the community directory', () => {
  it('shows a member the 31st community and on when they reach the end of the first 30', async () => {
    serveDirectory((params) =>
      params.cursor === 'after-30' ? [200, page(31, 45, null)] : [200, page(1, 30, 'after-30')]
    );

    renderScreen();

    expect(await screen.findByText('Community 30')).toBeTruthy();
    expect(screen.queryByText('Community 31')).toBeNull();

    await reachTheEnd();

    expect(await screen.findByText('Community 31')).toBeTruthy();
    expect(screen.getByText('Community 45')).toBeTruthy();
    expect(directoryReads().map((params) => params.cursor)).toEqual([undefined, 'after-30']);

    // The second page was the last: reaching the end again asks for nothing.
    await reachTheEnd();
    expect(directoryReads()).toHaveLength(2);
  });

  it('keys each row’s logo to its community, so a recycled row never shows the last one’s', async () => {
    serveDirectory(() => [200, page(1, 30, null)]);

    renderScreen();
    await screen.findByText('Community 30');

    const logos = screen.UNSAFE_getAllByType(Image);
    expect(logos.length).toBeGreaterThanOrEqual(30);
    for (const logo of logos) {
      expect(logo.props.recyclingKey).toBe((logo.props.source as { uri: string }).uri);
    }
  });

  it('keeps the communities shown when the next page fails, and asks again only from Try again', async () => {
    let failing = true;
    serveDirectory((params) => {
      if (params.cursor !== 'after-30') return [200, page(1, 30, 'after-30')];
      return failing ? [503, {}] : [200, page(31, 32, null)];
    });

    renderScreen();
    await screen.findByText('Community 30');

    await reachTheEnd();

    expect(await screen.findByText('We could not load more communities just now.')).toBeTruthy();
    expect(screen.getByText('Community 1')).toBeTruthy();
    expect(screen.getByText('Community 30')).toBeTruthy();
    expect(screen.queryByTestId('community-unavailable-error')).toBeNull();

    // Reaching the end again does not ask again: after a failure the member decides when.
    const readsAfterFailure = directoryReads().length;
    await reachTheEnd();
    expect(directoryReads()).toHaveLength(readsAfterFailure);

    failing = false;
    fireEvent.press(screen.getByLabelText('Try again to load more communities'));

    expect(await screen.findByText('Community 32')).toBeTruthy();
    expect(screen.queryByText('We could not load more communities just now.')).toBeNull();
  });

  it('starts again from the first page when the member picks a kind of community', async () => {
    serveDirectory((params) => {
      if (params.types === 'CityChapter') return [200, { data: { items: [entry(90)], nextCursor: null, hasMore: false } }];
      return params.cursor === 'after-30' ? [200, page(31, 45, null)] : [200, page(1, 30, 'after-30')];
    });

    renderScreen();
    await screen.findByText('Community 30');
    await reachTheEnd();
    await screen.findByText('Community 45');

    fireEvent.press(screen.getByLabelText('Show Local chapter'));

    expect(await screen.findByText('Community 90')).toBeTruthy();
    expect(screen.queryByText('Community 1')).toBeNull();
    expect(screen.queryByText('Community 31')).toBeNull();

    const reads = directoryReads();
    const last = reads[reads.length - 1];
    expect(last).toMatchObject({ types: 'CityChapter' });
    expect(last.cursor).toBeUndefined();
  });

  it('draws a first page that failed as the area’s panel, not as an empty directory', async () => {
    let failing = true;
    serveDirectory(() => (failing ? [503, {}] : [200, page(1, 3, null)]));

    renderScreen();

    expect(await screen.findByTestId('community-unavailable-error')).toBeTruthy();
    expect(screen.queryByTestId('community-unavailable-empty')).toBeNull();

    failing = false;
    fireEvent.press(screen.getByLabelText('Try again'));

    expect(await screen.findByText('Community 3')).toBeTruthy();
  });
});
