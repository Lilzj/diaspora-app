/**
 * The way back on offer, on the real pages (24 Dec 2026): a home, a listing and a job, each with one button for its
 * owner. The stand-in server remembers what it was told, so a page that did not read itself again would still show
 * the item off the market.
 */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import MockAdapter from 'axios-mock-adapter';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { ThemeProvider } from '@/design-system';
import { apiClient } from '@/lib/transport/apiClient';
import { useAuthStore } from '@/store/auth';

const LIVE = require('./fixtures-housing-detail-live.json') as {
  data: { id: string; landlord: { ownerUserId: string }; availability: Record<string, unknown> };
};
const mockId = '01a13a4e-b829-79a1-9800-8fe91eed58d1';
const OWNER = LIVE.data.landlord.ownerUserId;

const mockShowAlert = jest.fn();
const mockShowToast = jest.fn();
/** What the page does when it is in front again. */
const mockOnFocus = new Set<() => void>();
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => void mockOnFocus.add(effect),
  Link: ({ children }: { children: unknown }) => children,
  useLocalSearchParams: () => ({ id: mockId }),
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
}));
jest.mock('@/hooks/usePullToRefresh', () => ({
  useRefreshControl: () => undefined,
  useEffectRefresh: () => ({ nonce: 0, refreshControl: undefined }),
}));
jest.mock('@/providers/notification-provider', () => ({
  ...jest.requireActual('@/providers/notification-provider'),
  useNotification: () => ({ showAlert: mockShowAlert, showToast: mockShowToast }),
}));

/* eslint-disable import/first */
import { router } from 'expo-router';
import HousingDetail from '../housing/[id]';
import JobDetail from '../job/[id]';
import MarketplaceDetail from '../marketplace/[id]';
/* eslint-enable import/first */

// Each draws a whole page through its real hooks, which outlasts five seconds on a cold run.
jest.setTimeout(60000);
const PATIENT = { timeout: 20000 };

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const DAY = 24 * 60 * 60 * 1000;
const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString();

const LISTING = {
  listingId: mockId,
  title: 'Hand-woven baskets',
  description: 'Three nested baskets made by a co-operative.',
  categoryKey: 'furniture',
  listingType: 'FixedPrice',
  condition: 'New',
  price: { isDisclosed: true, amount: 1200, currency: 'MUR', isNegotiable: true, isFree: false },
  inventory: { quantity: 3, available: 3, sold: 0, isTracked: true },
  location: { countryCode: 'MU', cityName: 'Port Louis', displayName: 'Port Louis' },
  media: [],
  seller: { sellerId: 'seller-1', ownerUserId: OWNER, displayName: 'Aline Ramgoolam', sellerType: 'Member' },
  moderationState: 'Clear',
  canManage: true,
};

const JOB = {
  jobId: mockId,
  title: 'Kitchen porter',
  summary: 'Evenings.',
  description: 'Evenings, five days a week.',
  employer: {
    employerId: 'employer-1',
    ownerUserId: OWNER,
    displayName: 'Rose Hill Kitchens',
    organizationType: 'Individual',
    isIntermediary: false,
    companySize: 'Unspecified',
    countryCode: 'MU',
    isVerified: false,
  },
  categoryKey: 'hospitality',
  jobType: 'PartTime',
  skills: [],
  responsibilities: [],
  requirements: [],
  benefits: [],
  location: { countryCode: 'MU', cityName: 'Rose Hill', displayName: 'Rose Hill' },
  workArrangement: { workplaceType: 'OnSite', isRemote: false },
  salary: { isDisclosed: false },
  vacancyCount: 1,
  remainingVacancies: 1,
  publishedAt: '2026-09-14T16:26:00.000Z',
  guides: [],
  engagement: { viewCount: 0, applicationCount: 2, saveCount: 0 },
  canManage: true,
  isOnEmployerTeam: true,
};

let api: MockAdapter;
/** What the server holds. A page is told nothing else. */
let stored: Record<string, unknown>;

/** Serves `item` as it stands, and lets `routes` change it. A mock adapter answers from the first that matches. */
function serve(path: string, item: object, state: Record<string, unknown>, routes: Record<string, () => unknown[]>) {
  stored = { ...item, ...state };
  api.onGet(`${path}/${mockId}`).reply(() => [200, { data: stored }]);
  for (const [verb, answer] of Object.entries(routes)) {
    api.onPost(`${path}/${mockId}/${verb}`).reply(() => answer() as [number, unknown]);
  }
  // These three answer with a plain list, and everything else with a page of one.
  api.onGet(/\/financial\/currencies$/).reply(200, { data: [] });
  api.onGet(/\/placements\/[^/]+\/[^/]+$/).reply(200, { data: [] });
  api.onGet(/\/jobs\/categories$/).reply(200, { data: [] });
  api.onAny().reply(200, { data: { items: [] } });
}

const becomes = (change: Record<string, unknown>) => () => {
  stored = { ...stored, ...change };
  return [200, { data: stored }];
};

function open(Page: React.ComponentType) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <Page />
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

type AlertButton = { text: string; onPress?: () => void };
async function press(label: string, confirm: string) {
  fireEvent.press(await screen.findByText(label, {}, PATIENT));
  const { buttons } = mockShowAlert.mock.calls.at(-1)?.[0] as { buttons: AlertButton[] };
  await act(async () => buttons.find((button) => button.text === confirm)?.onPress?.());
}

/** The owner has saved something on the edit screen, and is back. */
async function comeBackFrom(editor: string, change: Record<string, unknown>) {
  expect(router.push).toHaveBeenLastCalledWith(editor);
  stored = { ...stored, ...change };
  await act(async () => [...mockOnFocus].forEach((effect) => effect()));
}

const posts = () => api.history.post.map((request) => request.url).filter((url) => url?.includes(mockId));

beforeEach(() => {
  jest.clearAllMocks();
  mockOnFocus.clear();
  api = new MockAdapter(apiClient);
  useAuthStore.setState({ user: { userId: OWNER, residenceCountry: 'MU' } as never });
});
afterEach(() => {
  api.restore();
  useAuthStore.setState({ user: null });
});

describe('a listing', () => {
  it('that ran out goes back on offer, and its page says until when', async () => {
    const until = inDays(60);
    serve('/marketplace/listings', LISTING, { status: 'Expired', expiresAt: inDays(-3) }, {
      publish: becomes({ status: 'Active', expiresAt: until }),
    });
    open(MarketplaceDetail);

    expect(await screen.findByText(/^It was on offer until /, {}, PATIENT)).toBeTruthy();
    await press('Put back on offer', 'Put back');

    expect(await screen.findByText(/^On offer until /, {}, PATIENT)).toBeTruthy();
    expect(screen.queryByText('Put back on offer')).toBeNull();
    expect(posts()).toEqual([`/marketplace/listings/${mockId}/publish`]);
  });

  it('comes out of the archive as a draft, and is published after that', async () => {
    serve('/marketplace/listings', LISTING, { status: 'Archived', expiresAt: inDays(-3) }, {
      restore: becomes({ status: 'Draft', expiresAt: null }),
      publish: becomes({ status: 'Active', expiresAt: inDays(60) }),
    });
    open(MarketplaceDetail);

    await press('Restore', 'Restore');
    await press('Publish', 'Publish');

    expect(await screen.findByText(/^On offer until /, {}, PATIENT)).toBeTruthy();
    expect(posts()).toEqual([`/marketplace/listings/${mockId}/restore`, `/marketplace/listings/${mockId}/publish`]);
  });

  it('that lacks something leads to its editor, and shows what was added there', async () => {
    serve('/marketplace/listings', LISTING, { status: 'Draft' }, {
      publish: () => [400, { detail: 'Before this listing can be published it still needs a price.' }],
    });
    open(MarketplaceDetail);

    await press('Publish', 'Publish');
    const { buttons } = mockShowAlert.mock.calls.at(-1)?.[0] as { buttons: AlertButton[] };
    buttons.find((button) => button.text === 'Edit it')?.onPress?.();
    await comeBackFrom(`/marketplace/edit/${mockId}`, { title: 'Hand-woven baskets, three' });

    expect((await screen.findAllByText('Hand-woven baskets, three', {}, PATIENT)).length).toBeGreaterThan(0);
  });

  it('shows what its owner changed on the edit screen, and is not read again for nothing', async () => {
    serve('/marketplace/listings', LISTING, { status: 'Active', expiresAt: inDays(20) }, {});
    open(MarketplaceDetail);
    const reads = () => api.history.get.filter((request) => request.url === `/marketplace/listings/${mockId}`).length;

    const edit = await screen.findByText('Edit listing', {}, PATIENT);
    const before = reads();
    await act(async () => [...mockOnFocus].forEach((effect) => effect()));
    expect(reads()).toBe(before);

    fireEvent.press(edit);
    await comeBackFrom(`/marketplace/edit/${mockId}`, { title: 'Hand-woven baskets, three' });
    expect((await screen.findAllByText('Hand-woven baskets, three', {}, PATIENT)).length).toBeGreaterThan(0);
  });

  it('offers nobody but its owner a way to publish it', async () => {
    useAuthStore.setState({ user: { userId: 'somebody-else', residenceCountry: 'MU' } as never });
    serve('/marketplace/listings', LISTING, { status: 'Expired', expiresAt: inDays(-3), canManage: false }, {});
    open(MarketplaceDetail);

    await waitFor(() => expect(screen.getAllByText('Hand-woven baskets').length).toBeGreaterThan(0), PATIENT);
    expect(screen.queryByText('Put back on offer')).toBeNull();
  });
});

describe('a home', () => {
  it('that was let goes back on offer', async () => {
    serve('/housing/listings', LIVE.data, { status: 'Occupied' }, { publish: becomes({ status: 'Available' }) });
    open(HousingDetail);

    expect(await screen.findByText('This home is let, so nobody can ask for it.', {}, PATIENT)).toBeTruthy();
    await press('Put back on offer', 'Put back');

    expect(await screen.findByText('On offer until you mark it as rented or remove it.', {}, PATIENT)).toBeTruthy();
    expect(posts()).toEqual([`/housing/listings/${mockId}/publish`]);
  });

  it('shows what its owner changed on the edit screen', async () => {
    serve('/housing/listings', LIVE.data, { status: 'Available' }, {});
    open(HousingDetail);

    fireEvent.press(await screen.findByText('Edit listing', {}, PATIENT));
    await comeBackFrom(`/housing/edit/${LIVE.data.id}`, { title: 'Two rooms, newly painted' });

    expect((await screen.findAllByText('Two rooms, newly painted', {}, PATIENT)).length).toBeGreaterThan(0);
  });
});

describe('a job', () => {
  it('past its closing date goes back on offer, with the people who applied', async () => {
    serve('/jobs', JOB, { status: 'Expired', canApply: false, closingAt: inDays(-3) }, {
      publish: becomes({ status: 'Open', canApply: true, closingAt: null }),
    });
    open(JobDetail);

    await press('Put back on offer', 'Put back');

    expect(await screen.findByText('Taking applications', {}, PATIENT)).toBeTruthy();
    expect(screen.getByText(/It stays open until you close it\./)).toBeTruthy();
    expect(screen.queryByText('Put back on offer')).toBeNull();
    // The figure under "Your job".
    expect(screen.getByText('2')).toBeTruthy();
    expect(posts()).toEqual([`/jobs/${mockId}/publish`]);
  });

  it('that was filled in the meantime says so, and stops offering it', async () => {
    serve('/jobs', JOB, { status: 'Expired', canApply: false, closingAt: inDays(-3) }, {
      publish: () => {
        stored = { ...stored, status: 'Filled' };
        return [409, { code: 'jobs.posting.filled', detail: 'This job has been filled.' }];
      },
    });
    open(JobDetail);

    await press('Put back on offer', 'Put back');

    expect(await screen.findByText('Someone has been hired for this job.', {}, PATIENT)).toBeTruthy();
    expect(screen.queryByText('Put back on offer')).toBeNull();
    expect(mockShowAlert).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: 'Not put back on offer', message: 'This job is already marked as filled.' })
    );
  });
});
