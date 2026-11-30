/**
 * The orders the community directory offers (30 Nov 2026).
 *
 * The directory offered "A–Z", which asks `GET /communities` for `sort=name`.
 * The route refuses that order: its cursor is keyed on a timestamp, so
 * `ReadSort` in the backend's `GetCommunityDirectory.cs` answers 400 rather than
 * paging by time under a name label. A member who chose A–Z saw "That did not
 * load … It is usually a passing problem", and Try again asked for the same
 * refused order.
 *
 * Which orders the route serves is read from `ReadSort` itself rather than
 * copied here, so a route that learns `name` lets the screen offer it again.
 * Each order the screen draws is pressed on a fresh screen, against a fake that
 * answers it the way the route would.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { apiClient } from '@/lib/transport/apiClient';
import { useCommunityContextStore } from '@/store/community-context';
import CommunityDiscoveryScreen from '@/app/community/index';
import { backendSourceRoot } from '../../lib/__tests__/support/backend-checkout';

const readFileSync: (path: string, encoding: string) => string = require('fs').readFileSync;
const existsSync: (path: string) => boolean = require('fs').existsSync;
const join: (...parts: string[]) => string = require('path').join;

const SOURCE_ROOT = backendSourceRoot();
const READ_SORT_FILE = SOURCE_ROOT
  ? join(
      SOURCE_ROOT,
      'Diaspora.Modules.CommunityProgramme',
      'Application',
      'Communities',
      'GetCommunityDirectory.cs'
    )
  : null;

// Skipped only where there is no backend checkout at all. A checkout without
// this file fails in `beforeAll` instead, since a skip there would pass for a
// route that had moved.
const describeAgainstTheRoute = SOURCE_ROOT ? describe : describe.skip;

/** What `ReadSort` does with each order a client can send. */
interface RouteOrders {
  /** Orders it serves, spelled as the client sends them. */
  served: string[];
  /** Orders it refuses by name. */
  refused: string[];
  /** What its `_` arm does with an order it does not name. */
  rest: 'served' | 'refused' | null;
}

/**
 * Reads `ReadSort`'s switch. Every arm must take one of two shapes, a list of
 * quoted orders or `_`, leading to `Result.Success` or `Result.Failure`. An arm
 * this cannot read fails the suite: skipping it could drop the one order that
 * matters.
 */
function readRouteOrders(source: string): RouteOrders {
  const text = source.split('\r\n').join('\n');
  const method = /Result<string> ReadSort\(string\? sort\)[\s\S]*?switch\s*\{([\s\S]*?)\n\s*\};/.exec(
    text
  );
  if (!method) {
    throw new Error('GetCommunityDirectory.cs has no ReadSort switch this test can read.');
  }

  const orders: RouteOrders = { served: [], refused: [], rest: null };
  const arms = method[1]
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  for (const line of arms) {
    const arm = /^(.+?)\s*=>\s*Result\.(Success|Failure)\b/.exec(line);
    if (!arm) throw new Error(`ReadSort has an arm this test cannot read: ${line}`);

    const [, pattern, outcome] = arm;
    if (pattern === '_') {
      orders.rest = outcome === 'Success' ? 'served' : 'refused';
      continue;
    }

    const names = [...pattern.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
    const leftOver = pattern.replace(/"[^"]+"/g, '').replace(/\bor\b/g, '').trim();
    if (names.length === 0 || leftOver !== '') {
      throw new Error(`ReadSort has an arm this test cannot read: ${line}`);
    }
    (outcome === 'Success' ? orders.served : orders.refused).push(...names);
  }

  return orders;
}

let orders: RouteOrders;

/** Whether the route serves `sort`, by `ReadSort`'s own arms. */
function servesIt(sort: unknown): boolean {
  const order = String(sort);
  if (orders.served.includes(order)) return true;
  if (orders.refused.includes(order)) return false;
  return orders.rest === 'served';
}

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

/** The directory screen's own page size. The lookup behind it asks for more. */
const DIRECTORY_PAGE = 30;

/**
 * How long a render may take to show what the fake answered. Generous, since
 * the full suite runs these beside four hundred other suites, and short of
 * `RENDERS` so a miss reports its own assertion rather than the test's timeout.
 */
const ANSWERED = { timeout: 5000 };

/** A test that draws the screen, here up to three times. */
const RENDERS = 20_000;

let mock: MockAdapter;
let client: QueryClient;

/** One directory row, as the route sends it. */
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

/**
 * Answers `GET /communities` as the route does. An order `ReadSort` serves gets
 * a page, and any other gets the route's 400. The community lookup behind the
 * screen reads the same route with a larger page and gets an empty one.
 */
function serveTheRoute() {
  mock.onGet('/communities').reply((config) => {
    const params = (config.params ?? {}) as Record<string, unknown>;
    if (!servesIt(params.sort)) {
      return [
        400,
        {
          type: 'https://diaspora.app/errors/communities.community.sort',
          title: 'Validation failed',
          status: 400,
          detail: `ReadSort does not serve "${String(params.sort)}".`,
        },
      ];
    }
    if (params.limit !== DIRECTORY_PAGE) {
      return [200, { data: { items: [], nextCursor: null, hasMore: false } }];
    }
    return [200, { data: { items: [1, 2, 3].map(entry), nextCursor: null, hasMore: false } }];
  });
  mock.onGet('/recommendations/communities').reply(200, { data: { items: [] } });
}

/** The parameters of each of the directory's own reads, in order. */
const directoryReads = () =>
  mock.history.get
    .filter((request) => request.url === '/communities' && request.params?.limit === DIRECTORY_PAGE)
    .map((request) => request.params as Record<string, unknown>);

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

/** Until nothing is being fetched, including a retry of a refused read. */
async function quiet() {
  await act(async () => {
    await settle();
  });
  await waitFor(() => expect(client.isFetching()).toBe(0), ANSWERED);
  await act(async () => {
    await settle();
  });
}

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

/** The sort options the screen draws, in order. */
const sortOptions = () => within(screen.getByLabelText('Sort communities')).getAllByRole('radio');

interface Pressed {
  /** The option, as a screen reader announces it. */
  label: string;
  /** The order the directory asked the route for once it was pressed. */
  sort: unknown;
  /** Whether the directory then drew its "That did not load" panel. */
  panel: boolean;
}

/**
 * Presses each order the screen offers, each on a fresh screen, and records
 * the order the directory then asked for and whether it failed. An option that
 * is already chosen asks for nothing new, and is recorded with the order the
 * screen opened on.
 */
async function pressEachOrder(): Promise<Pressed[]> {
  const first = renderScreen();
  await screen.findByText('Community 3', {}, ANSWERED);
  const count = sortOptions().length;
  first.unmount();

  const pressed: Pressed[] = [];
  for (let index = 0; index < count; index += 1) {
    client.clear();
    mock.resetHistory();
    const view = renderScreen();
    await screen.findByText('Community 3', {}, ANSWERED);

    const option = sortOptions()[index];
    fireEvent.press(option);
    await quiet();

    const reads = directoryReads();
    pressed.push({
      label: String(option.props.accessibilityLabel),
      sort: reads[reads.length - 1]?.sort,
      panel: screen.queryByTestId('community-unavailable-error') !== null,
    });
    view.unmount();
  }

  return pressed;
}

beforeEach(() => {
  // The directory retries a failed page once; `retryDelay: 0` keeps that quick.
  client = new QueryClient({
    defaultOptions: { queries: { gcTime: 0, retryDelay: 0 }, mutations: { gcTime: 0 } },
  });
  mock = new MockAdapter(apiClient, { delayResponse: 0 });
  useCommunityContextStore.getState().reset();
  serveTheRoute();
});

// At the top level, so it runs after the testing library's own cleanup has
// unmounted the screen. Inside the describe it ran first: the cache was cleared
// under a mounted screen, and the unmount that followed started each directory
// query's 30-minute garbage-collection timer on a query the cache no longer
// held. Nothing cleared those timers, and they kept Jest from exiting.
afterEach(() => {
  client.clear();
  mock.restore();
});

describeAgainstTheRoute('the orders the community directory offers', () => {
  beforeAll(() => {
    if (!existsSync(READ_SORT_FILE as string)) {
      throw new Error(
        `The backend checkout has no ${String(READ_SORT_FILE)}. ReadSort decides which orders ` +
          'the directory may offer, so a checkout without it fails rather than skips.'
      );
    }
    orders = readRouteOrders(readFileSync(READ_SORT_FILE as string, 'utf8'));
  });

  it('reads the orders the route serves from ReadSort itself', () => {
    expect({ servesSome: orders.served.length > 0, readsTheRest: orders.rest !== null }).toEqual({
      servesSome: true,
      readsTheRest: true,
    });
  });

  it('opens on an order the route serves', async () => {
    renderScreen();
    await screen.findByText('Community 3', {}, ANSWERED);

    const sorts = directoryReads().map((params) => params.sort);
    expect(sorts.length).toBeGreaterThan(0);
    expect(sorts.filter((sort) => !servesIt(sort))).toEqual([]);
  }, RENDERS);

  it('offers only orders the route serves', async () => {
    const pressed = await pressEachOrder();

    expect(pressed.length).toBeGreaterThan(0);
    expect(pressed.filter((option) => !servesIt(option.sort))).toEqual([]);
  }, RENDERS);

  it('shows communities, not "That did not load", whichever order a member picks', async () => {
    const pressed = await pressEachOrder();

    expect(pressed.length).toBeGreaterThan(0);
    expect(pressed.filter((option) => option.panel)).toEqual([]);
  }, RENDERS);
});
