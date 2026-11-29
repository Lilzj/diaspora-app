// ─────────────────────────────────────────────────────────────────────────────
// The community directory past its first page — 28 Nov 2026
//
// The directory screen read one page of 30 communities and stopped, so a member
// never saw a 31st. `useCommunityDirectoryPages` follows the route's cursor, one
// page each time it is asked. Driven at the network boundary through the real
// client, so a cursor sent under a name the route does not bind fails here.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { apiClient } from '@/lib/transport/apiClient';
import { communityDirectoryGapKeys } from '@/lib/api/community-gap-directory-api';
import { useCommunityDirectoryPages } from '../communities';

let mock: MockAdapter;
let client: QueryClient;

function wrapper({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  // The hook retries a failed page once, as the single-page hook does. Without
  // `retryDelay: 0` each failure here would wait a second for its retry.
  client = new QueryClient({
    defaultOptions: { queries: { gcTime: 0, retryDelay: 0 }, mutations: { gcTime: 0 } },
  });
  mock = new MockAdapter(apiClient, { delayResponse: 0 });
});

afterEach(() => {
  client.clear();
  mock.restore();
});

/** One directory row, as the route sends it. */
function entry(n: number, membershipState = 'None') {
  return {
    community: {
      id: `community-${n}`,
      slug: `community-${n}`,
      name: `Community ${n}`,
      type: 'NationalDiaspora',
      status: 'Active',
      visibility: 'Public',
    },
    membershipState,
    isPrimary: false,
  };
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

const firstThirty = { data: { items: range(1, 30).map((n) => entry(n)), nextCursor: 'after-30', hasMore: true } };

/** The parameters of each directory read, in the order they were sent. */
const asked = () =>
  mock.history.get
    .filter((request) => request.url === '/communities')
    .map((request) => request.params as Record<string, unknown>);

/** Long enough for a request the hook started to have reached the adapter. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('useCommunityDirectoryPages', () => {
  it('reads past the first page, sending the cursor the route returned and the same filters each time', async () => {
    mock.onGet('/communities').reply((config) =>
      config.params?.cursor === 'after-30'
        ? [200, { data: { items: range(31, 45).map((n) => entry(n)), nextCursor: null, hasMore: false } }]
        : [200, firstThirty]
    );

    const { result } = renderHook(
      () =>
        useCommunityDirectoryPages({ types: ['CityChapter'], sort: 'recent', includeJoined: false, limit: 30 }),
      { wrapper }
    );

    await waitFor(() => expect(result.current.entries).toHaveLength(30));
    expect(result.current.hasMore).toBe(true);

    act(() => result.current.loadMore());

    await waitFor(() => expect(result.current.hasMore).toBe(false));
    expect(result.current.entries).toHaveLength(45);
    expect(result.current.entries.slice(29, 32).map((row) => row.community.name)).toEqual([
      'Community 30',
      'Community 31',
      'Community 32',
    ]);

    const requests = asked();
    expect(requests.map((params) => params.cursor)).toEqual([undefined, 'after-30']);
    for (const params of requests) {
      expect(params).toMatchObject({ types: 'CityChapter', sort: 'recent', includeJoined: false, limit: 30 });
    }
  });

  it('asks for nothing more once the route stops handing over a cursor, whatever hasMore says', async () => {
    mock.onGet('/communities').reply(200, {
      data: { items: range(1, 30).map((n) => entry(n)), nextCursor: null, hasMore: true },
    });

    const { result } = renderHook(() => useCommunityDirectoryPages({ limit: 30 }), { wrapper });

    await waitFor(() => expect(result.current.entries).toHaveLength(30));
    expect(result.current.hasMore).toBe(false);

    await act(async () => {
      result.current.loadMore();
      await settle();
    });

    expect(asked()).toHaveLength(1);
  });

  it('asks for a page once, however often the end is reached while it is on its way', async () => {
    let release: () => void = () => undefined;

    mock.onGet('/communities').reply((config) =>
      config.params?.cursor === 'after-30'
        ? new Promise((resolve) => {
            release = () =>
              resolve([200, { data: { items: [entry(31)], nextCursor: null, hasMore: false } }]);
          })
        : [200, firstThirty]
    );

    const { result } = renderHook(() => useCommunityDirectoryPages({ limit: 30 }), { wrapper });

    await waitFor(() => expect(result.current.entries).toHaveLength(30));

    // Reached again before the screen redraws: the same `loadMore` a second
    // time, once the first request has gone out. (Called twice in one tick,
    // the second call cancels the first before it is sent, so both settings
    // would show a single request.)
    const { loadMore } = result.current;
    await act(async () => {
      loadMore();
      await settle();
      loadMore();
      await settle();
    });

    expect(asked().filter((params) => params.cursor === 'after-30')).toHaveLength(1);

    await act(async () => {
      release();
      await settle();
    });

    await waitFor(() => expect(result.current.entries).toHaveLength(31));
  });

  it('keeps what is shown when a later page fails, and asks again only when told to', async () => {
    let failing = true;

    mock.onGet('/communities').reply((config) => {
      if (config.params?.cursor !== 'after-30') return [200, firstThirty];
      return failing
        ? [503, {}]
        : [200, { data: { items: [entry(31), entry(32)], nextCursor: null, hasMore: false } }];
    });

    const { result } = renderHook(() => useCommunityDirectoryPages({ limit: 30 }), { wrapper });

    await waitFor(() => expect(result.current.entries).toHaveLength(30));

    act(() => result.current.loadMore());

    await waitFor(() => expect(result.current.loadMoreFailed).toBe(true));
    // Not a failed directory: the 30 already read stay, and nothing says otherwise.
    expect(result.current.isError).toBe(false);
    expect(result.current.unavailable).toBeNull();
    expect(result.current.entries).toHaveLength(30);
    expect(result.current.hasMore).toBe(true);

    failing = false;
    act(() => result.current.loadMore());

    await waitFor(() => expect(result.current.entries).toHaveLength(32));
    expect(result.current.loadMoreFailed).toBe(false);
  });

  it('is a failed directory when the first page fails', async () => {
    mock.onGet('/communities').reply(503, {});

    const { result } = renderHook(() => useCommunityDirectoryPages({ limit: 30 }), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.unavailable).toBe('error');
    expect(result.current.entries).toEqual([]);
    expect(result.current.hasMore).toBe(false);
    expect(result.current.loadMoreFailed).toBe(false);
  });

  it('reads every page again when a membership change refreshes the directory', async () => {
    let joined = false;

    mock.onGet('/communities').reply((config) =>
      config.params?.cursor === 'after-30'
        ? [200, { data: { items: [entry(31, joined ? 'Member' : 'None')], nextCursor: null, hasMore: false } }]
        : [200, firstThirty]
    );

    const { result } = renderHook(() => useCommunityDirectoryPages({ limit: 30 }), { wrapper });

    await waitFor(() => expect(result.current.entries).toHaveLength(30));
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.entries).toHaveLength(31));

    // What a join or a leave sends (`membership.ts`): the prefix every directory read sits under.
    joined = true;
    await act(async () => {
      await client.invalidateQueries({ queryKey: communityDirectoryGapKeys.directoryAll() });
    });

    await waitFor(() => expect(result.current.entries[30]?.membershipState).toBe('Member'));
    expect(asked().map((params) => params.cursor)).toEqual([undefined, 'after-30', undefined, 'after-30']);
  });
});
