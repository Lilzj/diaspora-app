/**
 * An organisation's page says what the server answered — 22 Dec 2026.
 *
 * Whoever tried to leave an organisation read "Not done … Open the page again in a moment to check",
 * whatever the reason was. An owner has to hand the organisation on first, and the server says so,
 * but its sentence was lost twice: the API client put general wording in its place, and the page
 * never looked at the error at all.
 *
 * Only the network is stubbed. The page, the API client, the error mapping and the alert are the
 * real ones, so what these tests find on the screen is what a member reads.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import type { OrganizationWire } from '@/types/community-life';

jest.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
  useLocalSearchParams: () => ({ id: '7c1e0f9a-2b7c-4d1a-9a55-0b6d2f4e4f1c' }),
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));

// eslint-disable-next-line import/first
import OrgProfileScreen from '../community-life/org/[id]';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads the whole page through real hooks; it can take longer than the default
// five seconds on a cold run.
jest.setTimeout(40000);

const ORG_ID = '7c1e0f9a-2b7c-4d1a-9a55-0b6d2f4e4f1c';
const ORGANISATION = `/community-life/organizations/${ORG_ID}`;
const LEAVE = `${ORGANISATION}/members/me`;
const NAME = 'Mauritian Association of Leeds';
const LOOK_AGAIN = 'That could not be completed just now. Open the page again in a moment to check.';

let mock: MockAdapter;
let consoleError: jest.SpyInstance;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  mock.restore();
  consoleError.mockRestore();
  // An unanswered request takes the app offline, and the next test starts online.
  useConnectivityStore.setState({ isOnline: true, source: 'assumed', lastSuccessAt: null });
});

/** The page as a member of the organisation reads it. */
const organisation = (over: Partial<OrganizationWire> = {}) => ({
  data: {
    organizationId: ORG_ID,
    name: NAME,
    summary: 'Bringing Mauritians in Leeds together',
    description: 'Founded 1998.',
    status: 'Published',
    membershipPolicy: 'Open',
    acceptsMembership: true,
    viewerMembershipStatus: 'Active',
    viewerMembershipRole: 'Member',
    statistics: { memberCount: 41, publishedEventCount: 0 },
    revision: 2,
    ...over,
  } satisfies OrganizationWire,
});

/** The body of a refusal, as the platform writes one: `code` for the app, `detail` for the person. */
const refusal = (code: string, detail: string) => ({ title: 'Refused', code, detail });

async function openPage() {
  // Whatever else the page asks for: it has no membership programme and no events.
  mock.onGet('/community-life/events').reply(200, { data: { items: [], nextCursor: null, hasMore: false } });
  mock.onAny().reply(404, {});

  // Nothing kept once the page is gone, or Jest waits five minutes for a finished mutation to expire.
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 }, mutations: { gcTime: 0 } },
  });

  render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <OrgProfileScreen />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );

  await screen.findAllByText(NAME, {}, { timeout: 20000 });
}

/** Presses Leave on the page, then Leave again in the question it asks. */
async function leave() {
  fireEvent.press(screen.getByRole('button', { name: 'Leave' }));
  await screen.findByText('Leave this organisation?');
  fireEvent.press(screen.getAllByRole('button', { name: 'Leave' }).at(-1)!);
}

describe('leaving an organisation', () => {
  it('says you have left, and the page stops treating you as a member', async () => {
    mock.onGet(ORGANISATION).replyOnce(200, organisation());
    mock.onDelete(LEAVE).reply(200, { data: null, meta: {} });
    mock.onGet(ORGANISATION).reply(
      200,
      organisation({
        viewerMembershipStatus: null,
        viewerMembershipRole: null,
        statistics: { memberCount: 40, publishedEventCount: 0 },
      })
    );
    await openPage();
    expect(screen.getByText('You are a member')).toBeTruthy();
    expect(screen.getByText('41')).toBeTruthy();

    await leave();

    expect(await screen.findByText('You have left')).toBeTruthy();
    expect(screen.queryByText('You are a member')).toBeNull();
    expect(screen.getByRole('button', { name: 'Join' })).toBeTruthy();
    expect(screen.getByText('40')).toBeTruthy();
    expect(mock.history.delete).toHaveLength(1);
  });

  // The first is ordinary: an administrator who leaves a private organisation may no longer open it.
  it.each([
    ['is closed to you now', () => mock.onGet(ORGANISATION).reply(404, {})],
    ['cannot be reached', () => mock.onGet(ORGANISATION).networkError()],
  ])('still says you have left when the page %s', async (_case, answerTheNextRead) => {
    mock.onGet(ORGANISATION).replyOnce(200, organisation({ viewerMembershipRole: 'Administrator' }));
    mock.onDelete(LEAVE).reply(200, { data: null, meta: {} });
    answerTheNextRead();
    await openPage();

    await leave();

    expect(await screen.findByText('You have left')).toBeTruthy();
    expect(screen.queryByText('Not done')).toBeNull();
    expect(screen.queryByText('You are a member')).toBeNull();
    // Nor does it still offer them what only an administrator may do.
    expect(screen.queryByRole('button', { name: 'Edit opening hours' })).toBeNull();
  });

  it('tells an owner why they cannot', async () => {
    // The page offers an owner no Leave button. Somebody given the organisation after it loaded
    // still has one, and theirs is the press the server refuses.
    mock.onGet(ORGANISATION).reply(200, organisation({ viewerMembershipRole: 'Administrator' }));
    mock
      .onDelete(LEAVE)
      .reply(
        409,
        refusal(
          'community-life.organization.owner-cannot-leave',
          'Hand the organization to somebody else before leaving it.'
        )
      );
    await openPage();

    await leave();

    expect(await screen.findByText('Not done')).toBeTruthy();
    expect(screen.getByText('Hand the organization to somebody else before leaving it.')).toBeTruthy();
    expect(screen.getByText('You are a member')).toBeTruthy();
  });

  // Neither is a reason to stay: one had no answer, and the other lost a race.
  it.each([
    ['nobody answers', () => mock.onDelete(LEAVE).networkError()],
    [
      'the membership changed at the same moment',
      () =>
        mock
          .onDelete(LEAVE)
          .reply(
            409,
            refusal(
              'Platform.Resource.ConcurrencyConflict',
              'The record was modified by another request. Reload and try again.'
            )
          ),
    ],
  ])('asks you to look again when %s', async (_case, answerTheLeave) => {
    mock.onGet(ORGANISATION).reply(200, organisation());
    answerTheLeave();
    await openPage();

    await leave();

    expect(await screen.findByText('Not done')).toBeTruthy();
    expect(screen.getByText(LOOK_AGAIN)).toBeTruthy();
  });
});

describe('the page’s other actions give the server’s reason too', () => {
  it('joining', async () => {
    mock.onGet(ORGANISATION).reply(200, organisation({ viewerMembershipStatus: null, viewerMembershipRole: null }));
    mock
      .onPost(`${ORGANISATION}/members`)
      .reply(403, refusal('community-life.membership.removed', 'An administrator removed you from that organization.'));
    await openPage();

    fireEvent.press(screen.getByRole('button', { name: 'Join' }));

    expect(await screen.findByText('Not sent')).toBeTruthy();
    expect(screen.getByText('An administrator removed you from that organization.')).toBeTruthy();
  });

  it('saving the opening hours', async () => {
    mock.onGet(ORGANISATION).reply(
      200,
      organisation({
        viewerMembershipRole: 'Owner',
        operatingHours: [{ day: 'Monday', opensAt: '09:00', closesAt: '17:00', isClosed: false }],
      })
    );
    mock
      .onPut(`${ORGANISATION}/operating-hours`)
      .reply(400, refusal('community-life.operating-hours.invalid', 'Those opening hours do not make sense.'));
    await openPage();

    fireEvent.press(screen.getByRole('button', { name: 'Edit opening hours' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Save opening hours' }));

    expect(await screen.findByText('Not saved')).toBeTruthy();
    expect(screen.getByText('Those opening hours do not make sense.')).toBeTruthy();
  });

  it('publishing', async () => {
    mock.onGet(ORGANISATION).reply(200, organisation({ status: 'Draft', viewerMembershipRole: 'Owner' }));
    mock
      .onPost(`${ORGANISATION}/publish`)
      .reply(
        400,
        refusal(
          'community-life.organization.not-publishable',
          'Add a description, a type and a place before publishing.'
        )
      );
    await openPage();

    fireEvent.press(screen.getByRole('button', { name: 'Publish this organisation' }));
    await screen.findByText('Publish this organisation?');
    fireEvent.press(screen.getByRole('button', { name: 'Make it public' }));

    expect(await screen.findByText('Not published')).toBeTruthy();
    expect(screen.getByText('Add a description, a type and a place before publishing.')).toBeTruthy();
  });
});
