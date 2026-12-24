/**
 * A member's checks are read again when something is said about them — 23 Dec 2026.
 *
 * The app keeps them for five minutes, and a reviewer who asks for more changes nothing else that it hears about:
 * the account stays under review. So whoever opened the notice was shown a check that was still being reviewed, and
 * the form that answers it stayed shut.
 */
import React from 'react';
import { AppState, Text } from 'react-native';
import MockAdapter from 'axios-mock-adapter';
import { usePathname } from 'expo-router';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RealtimeAlerts } from '@/components/RealtimeAlerts';
import { useMyAppeals, useMyVerifications, useTrustTimeline } from '@/hooks/trust';
import { trustKeys } from '@/lib/api/trust-api';
import { apiClient } from '@/lib/transport/apiClient';
import { useAuthStore } from '@/store/auth';

// As long as the finders wait, so that a failure names what was missing.
jest.setTimeout(30000);

type Notice = { title: string; body: string; targetRoute: string | null };

const mockShowToast = jest.fn();
let mockNotice: (notice: Notice) => void = () => undefined;
let mockTap: (payload: { targetRoute: string; notificationId: string }) => void = () => undefined;

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  usePathname: jest.fn(() => '/access-gateway'),
}));
jest.mock('@/providers/notification-provider', () => ({ useNotification: () => ({ showToast: mockShowToast }) }));
jest.mock('@/store/conversation', () => ({
  useConversationStore: { getState: () => ({ setUnreadTotal: jest.fn(), refreshUnreadTotal: jest.fn() }) },
}));
jest.mock('@/lib/integrations/providers/push', () => ({ setForegroundPresentation: jest.fn() }));
jest.mock('@/lib/integrations/push-lifecycle', () => ({
  pushProvider: () => ({
    onNotificationTapped: (listener: typeof mockTap) => {
      mockTap = listener;
      return () => undefined;
    },
  }),
}));
jest.mock('@/lib/transport/realtime', () => ({
  getRealtimeClient: () => ({
    connect: () => Promise.resolve(),
    getConnectionState: () => 'connected',
    onNotification: (listener: typeof mockNotice) => {
      mockNotice = listener;
      return () => undefined;
    },
    onMessage: () => () => undefined,
    onConversationUnread: () => () => undefined,
    onInboxCount: () => () => undefined,
    onConnectionStateChange: () => () => undefined,
  }),
}));

const ASKED_FOR_MORE = {
  title: 'Your verification needs something more',
  body: 'The reviewer of your Country verification needs more before deciding.',
  targetRoute: '/profile/trust-center',
};

let mock: MockAdapter;
let client: QueryClient;
let comeBack: () => void;

/** Whatever screen is open, reduced to what it holds of the member's check, their appeal, and the journey. */
function Standing() {
  const check = useMyVerifications().latestOfType('Country');
  const [appeal] = useMyAppeals().appeals;
  const [last] = useTrustTimeline().events;
  return (
    <>
      <Text>{check ? `the check is ${check.status}` : 'no answer yet'}</Text>
      <Text>{appeal ? `the appeal is ${appeal.status}` : 'no appeal'}</Text>
      <Text>{last ? `the journey ends with ${last.label}` : 'no journey'}</Text>
    </>
  );
}

const page = (item: object) => ({ data: { items: [item], totalCount: 1, page: 1, pageSize: 20 } });

/** The server's side: the check as it stands now. */
const nowReads = (status: string) =>
  mock
    .onGet('/trust/verifications')
    .reply(200, page({ verificationId: 'v-1', type: 'Country', status, submittedAt: '2026-12-18T10:00:00Z' }));
/** The same for an appeal against it, and for the last thing that the journey tells. */
const nowTells = (appeal: string, label: string) => {
  mock.onGet('/trust/appeals').reply(200, page({ appealId: 'a-1', status: appeal }));
  mock.onGet('/trust/timeline').reply(200, page({ eventId: label, label }));
};
const timesAsked = () => mock.history.get.filter((call) => call.url === '/trust/verifications').length;

async function openOn(pathname: string) {
  (usePathname as jest.Mock).mockReturnValue(pathname);
  nowReads('UnderReview');
  nowTells('PendingReview', 'Verification appeal filed');
  render(
    <QueryClientProvider client={client}>
      <RealtimeAlerts />
      <Standing />
    </QueryClientProvider>
  );
  expect(await screen.findByText('the check is UnderReview')).toBeTruthy();
  // The reviewer asks. Nothing on the phone knows it yet.
  nowReads('NeedMoreInfo');
}

beforeEach(() => {
  jest.clearAllMocks();
  mock = new MockAdapter(apiClient);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    comeBack = () => listener('active');
    return { remove: jest.fn() } as never;
  });
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: 'member-1', accountState: 'VerificationUnderReview' } as never,
  });
});

afterEach(() => {
  client.clear();
  mock.restore();
  jest.restoreAllMocks();
  useAuthStore.setState({ status: 'unknown', isAuthenticated: false, user: null });
});

it('reads them again when a notice about them arrives', async () => {
  await openOn('/access-gateway');

  act(() => mockNotice(ASKED_FOR_MORE));

  expect(await screen.findByText('the check is NeedMoreInfo')).toBeTruthy();
  expect(mockShowToast).toHaveBeenCalledWith(expect.objectContaining({ title: ASKED_FOR_MORE.title }));
});

it('reads them again on the page that the notice opens, where no toast is shown', async () => {
  await openOn('/profile/trust-center');

  act(() => mockNotice(ASKED_FOR_MORE));

  expect(await screen.findByText('the check is NeedMoreInfo')).toBeTruthy();
  expect(mockShowToast).not.toHaveBeenCalled();
});

it('reads them again when the member taps a push about them', async () => {
  await openOn('/explore');

  act(() => mockTap({ targetRoute: ASKED_FOR_MORE.targetRoute, notificationId: 'n-1' }));

  expect(await screen.findByText('the check is NeedMoreInfo')).toBeTruthy();
});

/** An appeal decides the check it is about, and the Trust Centre has a tab that tells of both. */
it.each([
  ['a refusal', '/profile/trust-center', 'Rejected', 'PendingReview', 'Country verification declined'],
  ['a decided appeal', '/profile/appeals', 'Approved', 'Approved', 'Appeal upheld'],
])('reads the check, the appeal and the journey again at the notice of %s', async (_, targetRoute, check, appeal, label) => {
  await openOn('/profile/trust-center');
  expect(await screen.findByText('the journey ends with Verification appeal filed')).toBeTruthy();
  nowReads(check);
  nowTells(appeal, label);

  act(() => mockNotice({ title: 'Decided', body: '', targetRoute }));

  expect(await screen.findByText(`the check is ${check}`)).toBeTruthy();
  expect(await screen.findByText(`the appeal is ${appeal}`)).toBeTruthy();
  expect(await screen.findByText(`the journey ends with ${label}`)).toBeTruthy();
});

it('leaves them alone when a notice is about something else', async () => {
  await openOn('/access-gateway');

  act(() => mockNotice({ title: 'New message', body: '', targetRoute: '/conversation/c-1' }));
  act(() => mockTap({ targetRoute: '/housing/h-1', notificationId: 'n-2' }));

  await waitFor(() => expect(mockShowToast).toHaveBeenCalled());
  expect(timesAsked()).toBe(1);
  expect(client.getQueryCache().findAll({ queryKey: trustKeys.verifications() }).map((query) => query.state.isInvalidated)).toEqual([false]);
});

it.each(['/access-gateway', '/profile/trust-center', '/profile/appeals'])(
  'reads them again on return to %s, which says whose turn it is',
  async (pathname) => {
    await openOn(pathname);

    act(() => comeBack());

    expect(await screen.findByText('the check is NeedMoreInfo')).toBeTruthy();
  }
);

/** The camera sends the app away and back. Nothing may be read, and so nothing can fail, under a half-filled form. */
it('waits with it on return to a form, until the next screen asks', async () => {
  await openOn('/verification/diaspora');

  act(() => comeBack());
  await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(timesAsked()).toBe(1);
  expect(screen.getByText('the check is UnderReview')).toBeTruthy();

  screen.rerender(
    <QueryClientProvider client={client}>
      <RealtimeAlerts />
      <Standing key="the next screen" />
    </QueryClientProvider>
  );
  expect(await screen.findByText('the check is NeedMoreInfo')).toBeTruthy();
});
