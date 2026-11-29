/**
 * The communities the lookup can name (29 Nov 2026).
 *
 * `useAvailableCommunities` was the app's only way to put a name to a community
 * id, and it read one directory page. It asked for 250, and the route serves at
 * most 50 a page, newest first (`CommunityProgrammeLimits.PageSize`,
 * `MaxPageSize = 50`), cutting a larger `limit` without saying so. The route
 * lists only public communities that are open or suspended, so a community still
 * pending, as every new one starts, or a private one, was on no page at all. The
 * membership set could not supply a name either: `CommunityMembershipResponse`
 * carries the id alone. The lookup now reads by id what its page does not hold.
 *
 * These tests run the real hooks and components against a fake of the routes
 * they read, which serves the way the backend does: at most 50 a page and
 * newest first, one community by id or handle, and the member's relationships
 * as ids. Of 60 listed communities, the member belongs to the 45th, 55th and
 * 58th newest, with the 55th as their primary, and is interested in the 57th.
 *
 * Each test of what a member sees has a control on the lookup's page: the 45th,
 * or the 9th where the member holds no relationship. The 45th is also outside
 * the 40 the switcher reads for itself, so the switcher can only show it through
 * "My communities".
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { apiClient } from '@/lib/transport/apiClient';
import { clearCommunityPersistence, readCommunityMetadata } from '@/lib/community/persistence';
import { useAuthStore } from '@/store/auth';
import { useCommunityContextStore } from '@/store/community-context';
import { useCommunity, useCommunityContext } from '@/hooks/communities';
import {
  CommunityFilterBar,
  CommunityScopeChip,
  CommunitySelectorSheet,
} from '@/components/community-directory/CommunitySelector';
import { EventCommunityLink } from '@/components/EventCommunityLink';
import CommunitySettingsScreen from '@/app/community/settings';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

/** Public, open communities: what the directory lists. `1` is the newest, the order it serves. */
const LISTED = Array.from({ length: 60 }, (_, i) => i + 1);

/**
 * Communities the directory never lists, which can still be read by id: one
 * founded and still pending, as every new community starts, one private, and
 * one archived.
 */
const UNLISTED: Record<number, { status: string; visibility: string }> = {
  61: { status: 'Pending', visibility: 'Public' },
  62: { status: 'Active', visibility: 'Private' },
  63: { status: 'Archived', visibility: 'Public' },
};

/** The page the route serves for a requested `limit`: `CommunityProgrammeLimits.PageSize`. */
function servedPageSize(requested: unknown): number {
  if (typeof requested !== 'number' || requested < 1) return 20;
  return Math.min(requested, 50);
}

const idOf = (n: number) => `c-${n}`;
const nameOf = (n: number) => `Community ${n}`;

/** No community has this id, so the route answers 404 for it. */
const MISSING = 'c-404';

/** The member's relationships. Read when a request arrives, so a test can change them first. */
let member: { memberOf: number[]; interestedIn: number[]; primary: number | null };

/** Everyone the member belongs to or is interested in, on the page and off it. */
const OWN = [45, 55, 57, 58];

/** Reads by id held back until a test lets them answer, by community. */
let holding: Map<number, (() => void)[]>;

function release(n: number) {
  const waiting = holding.get(n) ?? [];
  holding.delete(n);
  for (const answer of waiting) answer();
}

/** Directory pages held back until a test lets them answer, or null to answer at once. */
let pageHeld: (() => void)[] | null;

function releasePage() {
  const waiting = pageHeld ?? [];
  pageHeld = null;
  for (const answer of waiting) answer();
}

function stateOf(n: number): string {
  if (member.memberOf.includes(n)) return 'Member';
  if (member.interestedIn.includes(n)) return 'Interested';
  return 'None';
}

function communityWire(n: number) {
  return {
    id: idOf(n),
    slug: `community-${n}`,
    name: nameOf(n),
    type: 'NationalDiaspora',
    status: UNLISTED[n]?.status ?? 'Active',
    visibility: UNLISTED[n]?.visibility ?? 'Public',
    origin: { countryCode: null, countryName: null },
    identity: { iconName: 'people' },
  };
}

let mock: MockAdapter;
let client: QueryClient;

function serveTheRoutes() {
  // `GET /communities/me/memberships`, ids only. Registered before the profile
  // route, which would otherwise take `me` for a handle.
  mock.onGet('/communities/me/memberships').reply(() => [
    200,
    {
      data: {
        memberships: [...member.memberOf, ...member.interestedIn].map((n) => ({
          communityId: idOf(n),
          state: stateOf(n),
          isPrimary: n === member.primary,
          roles: [],
          capabilities: { communityId: idOf(n), canPostToCommunity: member.memberOf.includes(n) },
          visibility: 'Private',
        })),
        primaryCommunityId: member.primary === null ? null : idOf(member.primary),
        fetchedAt: '2026-11-29T09:00:00Z',
      },
    },
  ]);

  // `GET /communities`: the listed ones, newest first, a cursor to the next
  // page, and the page size cut to what the route serves.
  mock.onGet('/communities').reply((config) => {
    const params = (config.params ?? {}) as Record<string, unknown>;
    const limit = servedPageSize(params.limit);
    const text = typeof params.query === 'string' ? params.query.trim().toLowerCase() : '';
    const pool = LISTED.filter((n) => !text || nameOf(n).toLowerCase().includes(text));
    const start = typeof params.cursor === 'string' ? Number(params.cursor.replace('after-', '')) : 0;
    const page = pool.slice(start, start + limit);
    const hasMore = start + limit < pool.length;
    const answer: [number, unknown] = [
      200,
      {
        data: {
          items: page.map((n) => ({
            community: communityWire(n),
            membershipState: stateOf(n),
            isPrimary: n === member.primary,
          })),
          nextCursor: hasMore ? `after-${start + limit}` : null,
          hasMore,
          totalCount: null,
        },
      },
    ];
    if (!pageHeld) return answer;
    const waiting = pageHeld;
    return new Promise((resolve) => waiting.push(() => resolve(answer)));
  });

  // `GET /communities/{idOrSlug}`: any of them, by id or by handle. The backend
  // reads a private one only to somebody holding a membership row, which is
  // the only caller these tests have.
  const readable = [...LISTED, ...Object.keys(UNLISTED).map(Number)];
  mock.onGet(/\/communities\/[^/]+$/).reply((config) => {
    const key = decodeURIComponent(String(config.url).split('/').pop() ?? '');
    const n = readable.find((candidate) => idOf(candidate) === key || `community-${candidate}` === key);
    const answer: [number, unknown] = n === undefined ? [404, {}] : [200, { data: communityWire(n) }];
    const waiting = n === undefined ? undefined : holding.get(n);
    if (!waiting) return answer;
    return new Promise((resolve) => waiting.push(() => resolve(answer)));
  });

  mock.onGet('/recommendations/communities').reply(200, { data: { items: [] } });
}

/** The parameters of each directory read, in order. */
const directoryReads = () =>
  mock.history.get
    .filter((request) => request.url === '/communities')
    .map((request) => (request.params ?? {}) as Record<string, unknown>);

/** How many times one community was read by id. */
const readsOf = (id: string) =>
  mock.history.get.filter((request) => request.url === `/communities/${id}`).length;

const signedOut = useAuthStore.getState();

beforeEach(async () => {
  member = { memberOf: [45, 55, 58], interestedIn: [57], primary: 55 };
  holding = new Map();
  pageHeld = null;
  client = new QueryClient({
    defaultOptions: { queries: { gcTime: 0, retryDelay: 0 }, mutations: { gcTime: 0 } },
  });
  mock = new MockAdapter(apiClient, { delayResponse: 0 });
  serveTheRoutes();
  await clearCommunityPersistence();
  useCommunityContextStore.getState().reset();
  useAuthStore.setState({ isAuthenticated: true });
});

afterEach(() => {
  client.clear();
  mock.restore();
  useAuthStore.setState(signedOut, true);
});

function Providers({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>{children}</ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

/**
 * Long enough for every read here to answer, and short enough that a name that
 * never arrives fails with what was there instead. `jest.setup.js` gives
 * `waitFor` five seconds, the same as a test's own timeout, so without this a
 * missing name reads as a timeout and says nothing.
 */
const ANSWERED = { timeout: 2000 };

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));

/** Every read here has answered, and React has drawn what they changed. */
async function quiet() {
  await waitFor(() => expect(client.isFetching()).toBe(0));
  await settle();
}

/** Every community name on screen, in order. */
const namesShown = () =>
  screen.queryAllByText(/^Community \d+$/).map((node) => String(node.props.children));

/** The store's choice and the context's name for it. */
function chosen(context: { activeCommunity: { name: string } | null }) {
  const state = useCommunityContextStore.getState();
  return {
    mode: state.mode,
    activeCommunityId: state.activeCommunityId,
    activeCommunity: context.activeCommunity?.name ?? null,
  };
}

describe('what a member sees of communities the lookup’s page does not hold', () => {
  it('asks the directory for no more in a page than the route serves', async () => {
    renderHook(() => useCommunityContext(), { wrapper: Providers });
    await waitFor(() => expect(directoryReads().length).toBeGreaterThan(0));

    // The route answers `limit=250` with 50 rows and nothing to say it cut the page.
    for (const params of directoryReads()) {
      expect(params.limit).toBeLessThanOrEqual(servedPageSize(params.limit));
    }
  });

  it('can name every community the member belongs to or is interested in, and their primary', async () => {
    const { result } = renderHook(() => useCommunityContext(), { wrapper: Providers });
    const named = () =>
      OWN.map(
        (n) => result.current.availableCommunities.find((ref) => ref.id === idOf(n))?.name ?? null
      );

    await waitFor(() => expect(result.current.membershipSet.memberships).toHaveLength(4));
    await waitFor(() => expect(named()[0]).toBe(nameOf(45)));

    await waitFor(
      () =>
        expect({ named: named(), primary: result.current.primaryCommunity?.name ?? null }).toEqual({
          named: OWN.map(nameOf),
          primary: nameOf(55),
        }),
      ANSWERED
    );
  });

  it.each([
    ['still pending, as every community starts when a member founds it', 61],
    ['private', 62],
  ])('can name a community the member belongs to that the directory never lists: %s', async (_, n) => {
    member = { memberOf: [45, n], interestedIn: [], primary: null };
    const { result } = renderHook(() => useCommunityContext(), { wrapper: Providers });
    const named = () =>
      [45, n].map(
        (m) => result.current.availableCommunities.find((ref) => ref.id === idOf(m))?.name ?? null
      );

    await waitFor(() => expect(result.current.membershipSet.memberships).toHaveLength(2));
    await waitFor(() => expect(named()[0]).toBe(nameOf(45)));

    await waitFor(() => expect(named()).toEqual([nameOf(45), nameOf(n)]), ANSWERED);
  });

  it('lists them in the switcher', async () => {
    render(
      <Providers>
        <CommunitySelectorSheet visible onClose={() => undefined} />
      </Providers>
    );

    await waitFor(() => expect(namesShown()).toContain(nameOf(45)));
    await waitFor(
      () => expect(namesShown()).toEqual(expect.arrayContaining(OWN.map(nameOf))),
      ANSWERED
    );
  });

  it('lists them in community settings', async () => {
    render(
      <Providers>
        <CommunitySettingsScreen />
      </Providers>
    );

    await waitFor(() => expect(namesShown()).toContain(nameOf(45)));
    await waitFor(
      () => expect(namesShown()).toEqual(expect.arrayContaining(OWN.map(nameOf))),
      ANSWERED
    );
  });

  it.each([
    ['on the lookup’s page', 45],
    ['older than the 50 newest', 55],
  ])('names a primary community %s on the scope chip and the filter bar', async (_, primary) => {
    member.primary = primary;
    useCommunityContextStore.getState().setMode('PRIMARY_COMMUNITY');

    render(
      <Providers>
        <CommunityScopeChip onPress={() => undefined} />
        <CommunityFilterBar onOpenSelector={() => undefined} />
      </Providers>
    );
    const label = (pattern: RegExp) => String(screen.getByLabelText(pattern).props.accessibilityLabel);

    // The bar draws the primary's chip once the membership set has answered.
    await waitFor(() => expect(screen.getByLabelText(/, currently applied$/)).toBeTruthy());

    await waitFor(
      () =>
        expect({
          chip: label(/^Community filter: /),
          bar: label(/, currently applied$/),
        }).toEqual({
          chip: expect.stringMatching(new RegExp(`^Community filter: ${nameOf(primary)}, `)),
          bar: `Filter by ${nameOf(primary)}, currently applied`,
        }),
      ANSWERED
    );
  });

  it.each([
    ['on the lookup’s page', 45],
    ['older than the 50 newest', 59],
  ])('names the community an event was posted in, %s, and links to it', async (_, n) => {
    render(
      <Providers>
        <EventCommunityLink communityId={idOf(n)} />
      </Providers>
    );
    const link = () => screen.getByLabelText(/^Posted in /);

    await waitFor(
      () =>
        expect({ label: link().props.accessibilityLabel, role: link().props.accessibilityRole }).toEqual({
          label: `Posted in ${nameOf(n)}`,
          role: 'link',
        }),
      ANSWERED
    );
    await quiet();
  });

  it.each([
    ['on the lookup’s page', 9],
    ['older than the 50 newest', 59],
  ])('keeps the member on a community they chose %s', async (_, n) => {
    // Chosen in the switcher, whose search reads the route itself and finds any
    // community. Here the choice is already made when the context starts, as it
    // is when the app opens again.
    useCommunityContextStore.getState().switchTo(idOf(n));

    const { result } = renderHook(() => useCommunityContext(), { wrapper: Providers });
    await waitFor(() => expect(result.current.membershipSet.memberships).toHaveLength(4));
    await waitFor(() => expect(result.current.availableCommunities.length).toBeGreaterThan(0));
    await settle();

    expect({
      ...chosen(result.current),
      stillRecent: useCommunityContextStore.getState().recentCommunityIds.includes(idOf(n)),
    }).toEqual({
      mode: 'SELECTED_COMMUNITY',
      activeCommunityId: idOf(n),
      activeCommunity: nameOf(n),
      stillRecent: true,
    });
  });
});

describe('how the lookup names what its page does not hold', () => {
  it('reads by id only what the page does not hold, and each of those once', async () => {
    // The page answers last, as a slow directory does, so the member's own
    // communities are known before it is. They wait for it, rather than every
    // one of them being read.
    pageHeld = [];
    const { result } = renderHook(() => useCommunityContext(), { wrapper: Providers });
    await waitFor(() => expect(result.current.membershipSet.memberships).toHaveLength(4));
    await settle();
    expect(OWN.map((n) => readsOf(idOf(n)))).toEqual([0, 0, 0, 0]);

    releasePage();
    await waitFor(() => expect(result.current.primaryCommunity?.name).toBe(nameOf(55)), ANSWERED);
    await settle();

    // The 45th is on the page. The other three are not.
    expect(OWN.map((n) => readsOf(idOf(n)))).toEqual([0, 1, 1, 1]);
  });

  it('keeps a chosen community while the read that would name it is on its way', async () => {
    holding.set(59, []);
    useCommunityContextStore.getState().switchTo(idOf(59));

    const { result } = renderHook(() => useCommunityContext(), { wrapper: Providers });
    await waitFor(() => expect(result.current.membershipSet.memberships).toHaveLength(4));
    // The page has answered, and the read by id has gone out and is waiting.
    await waitFor(() => expect(holding.get(59)).toHaveLength(1));
    await settle();

    expect(chosen(result.current)).toEqual({
      mode: 'SELECTED_COMMUNITY',
      activeCommunityId: idOf(59),
      activeCommunity: null,
    });

    release(59);

    await waitFor(() => expect(result.current.activeCommunity?.name).toBe(nameOf(59)), ANSWERED);
    expect(useCommunityContextStore.getState().activeCommunityId).toBe(idOf(59));
  });

  it.each([
    ['the route has no such community', MISSING],
    ['it has been archived', idOf(63)],
  ])('lets go of a chosen community when %s, asking once', async (_, id) => {
    useCommunityContextStore.getState().switchTo(id);

    const { result } = renderHook(() => useCommunityContext(), { wrapper: Providers });
    await waitFor(() => expect(result.current.membershipSet.memberships).toHaveLength(4));

    // §75's chain: back to the primary.
    await waitFor(
      () => expect(useCommunityContextStore.getState().activeCommunityId).toBe(idOf(55)),
      ANSWERED
    );
    expect(useCommunityContextStore.getState().recentCommunityIds).not.toContain(id);
    expect(readsOf(id)).toBe(1);
  });

  it('keeps an older community the member visited in “Recently visited”', async () => {
    useCommunityContextStore.getState().switchTo(idOf(59));
    useCommunityContextStore.getState().switchTo(idOf(9));

    render(
      <Providers>
        <CommunitySelectorSheet visible onClose={() => undefined} />
      </Providers>
    );

    await waitFor(() => expect(namesShown()).toContain(nameOf(9)));
    await waitFor(() => expect(namesShown()).toContain(nameOf(59)), ANSWERED);
    expect(useCommunityContextStore.getState().recentCommunityIds).toEqual([idOf(9), idOf(59)]);
  });

  it('saves none of what it reads by id to the device', async () => {
    const { result } = renderHook(() => useCommunityContext(), { wrapper: Providers });
    await waitFor(() => expect(result.current.primaryCommunity?.name).toBe(nameOf(55)), ANSWERED);
    await settle();

    const saved = (await readCommunityMetadata()).map((entry) => entry.id);
    // The directory page is saved, as it always was: what anybody browsing sees.
    expect(saved).toContain(idOf(45));
    // The member's own communities off the page are not. A saved list of them
    // would be a record of what they belong to (§41).
    expect(saved.filter((id) => [55, 57, 58].map(idOf).includes(id))).toEqual([]);
  });

  it('names one from what the device saved when its read cannot reach the network', async () => {
    // The member opened its page once, and a page read saves what it reads.
    const opened = renderHook(() => useCommunity(idOf(55)), { wrapper: Providers });
    await waitFor(() => expect(opened.result.current.data?.name).toBe(nameOf(55)));
    await settle();
    opened.unmount();
    client.clear();

    mock.reset();
    mock.onGet(`/communities/${idOf(55)}`).networkError();
    serveTheRoutes();

    const { result } = renderHook(() => useCommunityContext(), { wrapper: Providers });
    await waitFor(() => expect(result.current.membershipSet.memberships).toHaveLength(4));
    await waitFor(() => expect(readsOf(idOf(55))).toBeGreaterThan(0));
    await settle();

    expect(result.current.primaryCommunity?.name).toBe(nameOf(55));
  });

  it('still calls a community the member cannot read “a community”, and asks once', async () => {
    render(
      <Providers>
        <EventCommunityLink communityId={MISSING} />
      </Providers>
    );

    await waitFor(() => expect(readsOf(MISSING)).toBe(1));
    await quiet();

    const link = screen.getByLabelText(/^Posted in /);
    expect({ label: link.props.accessibilityLabel, role: link.props.accessibilityRole }).toEqual({
      label: 'Posted in a community',
      role: 'text',
    });
    expect(readsOf(MISSING)).toBe(1);
  });
});
