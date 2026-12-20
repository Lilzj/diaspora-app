/**
 * An open poll stays on screen when a refresh of its progress fails.
 *
 * An open poll refreshes on a timer, and since 20 Dec 2026 reads are sent while
 * the app believes it is offline (`providers/query-defaults.ts`), so offline
 * every one of those refreshes fails. The screen drew any failure in place of the
 * poll. Now the failure is drawn only for a poll that was never read, as
 * `ListState` already asks of lists. A live campaign has the same refresh and the
 * same line; its screen reads eight more queries, so the poll stands for both.
 */
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { usePoll } from '@/hooks/community-life';
import { toFinancialError } from '@/lib/transport/financial-errors';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import type { CommunityPoll } from '@/types/community-advanced';

jest.mock('@/hooks/community-life', () => ({
  usePoll: jest.fn(),
  usePollResult: jest.fn(() => ({ result: null, isLoading: false })),
  useSubmitPollResponse: jest.fn(() => ({ mutate: jest.fn(), isPending: false, isError: false, error: null })),
  usePollAction: jest.fn(() => ({ mutate: jest.fn(), isPending: false, isError: false, error: null })),
}));
jest.mock('@/lib/platform/community-analytics', () => ({ trackCommunityEvent: jest.fn() }));

// eslint-disable-next-line import/first
import PollScreen from '../community-life/poll/[id]';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const POLL: CommunityPoll = {
  pollId: 'poll-1',
  question: 'Should the summer picnic move to Saturday?',
  status: 'Open',
  votingType: 'SingleChoice',
  audience: 'Public',
  options: [
    { optionId: 'yes', label: 'Yes', sortOrder: 0 },
    { optionId: 'no', label: 'No', sortOrder: 1 },
  ],
  isAnonymous: false,
  allowsChange: true,
  organizationName: 'A community organisation',
  createdBy: 'organiser-1',
  totalResponses: 4,
  hasVoted: false,
  canVote: true,
  canManage: false,
  createdAt: '2026-12-01T10:00:00Z',
};

/** What a refresh with no connection fails with: an axios error with no response. */
const OFFLINE = toFinancialError(
  Object.assign(new Error('Network Error'), { isAxiosError: true, code: 'ERR_NETWORK', config: {}, toJSON: () => ({}) }),
  'read'
);

function pollRead(poll: CommunityPoll | undefined) {
  jest.mocked(usePoll).mockReturnValue({
    poll,
    isLoading: false,
    isError: true,
    error: OFFLINE,
    refetch: jest.fn(),
    isEnabled: true,
  } as unknown as ReturnType<typeof usePoll>);
}

function renderPoll() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <PollScreen />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  useAuthStore.setState({ isAuthenticated: true, user: { accountState: 'FullCommunityAccess' } as never });
});

it('keeps an open poll on screen when its refresh fails', () => {
  pollRead(POLL);
  renderPoll();

  expect(screen.getByText('Should the summer picnic move to Saturday?')).toBeTruthy();
  expect(screen.queryByText(OFFLINE.message)).toBeNull();
});

it('draws the failure for a poll it never read', () => {
  pollRead(undefined);
  renderPoll();

  expect(screen.getByText(OFFLINE.message)).toBeTruthy();
  expect(screen.queryByText('Should the summer picnic move to Saturday?')).toBeNull();
});
