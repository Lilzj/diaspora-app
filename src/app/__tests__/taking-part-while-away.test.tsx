/**
 * Voting, and applying to help, while the organisation is suspended or archived (2 Jan 2027).
 *
 * The server takes neither for now, and says why in words that do not tell what became of the organisation. The page
 * says it once, where the button would be, and never that the poll is open for voting. When the organisation goes away
 * while the page is open, the refused request says it and the page is read again.
 */
import React from 'react';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import * as hooks from '@/hooks/community-life';
import { apiClient } from '@/lib/transport/apiClient';
import { communityProgrammeKeys } from '@/lib/api/community-programme-api';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import type { CommunityPoll, VolunteerOpportunity } from '@/types/community-advanced';

jest.mock('@/hooks/community-life', () => ({
  ...jest.requireActual('@/hooks/community-life'),
  usePoll: jest.fn(),
  usePollResult: jest.fn(() => ({ result: null, isLoading: false })),
  useOpportunity: jest.fn(),
}));
jest.mock('@/lib/platform/community-analytics', () => ({ trackCommunityEvent: jest.fn() }));

// eslint-disable-next-line import/first
import PollScreen from '../community-life/poll/[id]';
// eslint-disable-next-line import/first
import OpportunityScreen from '../community-life/volunteer/[id]';

const NO_VOTES = 'This organization is not active at the moment, so nobody can vote in its polls.';
const NO_HELP = 'This organization is not active at the moment, so nobody can apply to help it.';
const OPEN = 'This poll is open for voting.';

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

const WORK = {
  opportunityId: 'work-1',
  organizationId: 'org-1',
  organizationName: 'A community organisation',
  title: 'Foodbank stewards',
  description: 'Help us run the foodbank.',
  cause: 'Food',
  status: 'Published',
  shifts: [],
  requiredSkills: [],
  requirements: [],
  location: { cityName: 'London' },
  filledCount: 0,
  waitlistCount: 0,
  isFull: false,
  myApplicationStatus: 'NotApplied',
  canApply: true,
  canManage: false,
} as unknown as VolunteerOpportunity;

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const read = { isLoading: false, isError: false, error: null, refetch: jest.fn(), isEnabled: true };
const showPoll = (poll: Partial<CommunityPoll>) =>
  jest.mocked(hooks.usePoll).mockReturnValue({ ...read, poll: { ...POLL, ...poll } } as never);
const showWork = (work: Partial<VolunteerOpportunity>) =>
  jest.mocked(hooks.useOpportunity).mockReturnValue({ ...read, opportunity: { ...WORK, ...work } } as never);

let client: QueryClient;

const Around = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={client}>
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <NotificationProvider>{children}</NotificationProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  </QueryClientProvider>
);

/** What the server answers while the organisation is away. */
const refused = (detail: string) =>
  Object.assign(new Error('Request failed'), {
    isAxiosError: true,
    config: {},
    response: { status: 409, data: { code: 'communities.organization.not-active', detail } },
    toJSON: () => ({}),
  });

const offline = Object.assign(new Error('Network Error'), {
  isAxiosError: true,
  code: 'ERR_NETWORK',
  config: {},
  toJSON: () => ({}),
});

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  useAuthStore.setState({ isAuthenticated: true, user: { accountState: 'FullCommunityAccess' } as never });
});

afterEach(() => {
  jest.restoreAllMocks();
  client.clear();
});

describe('a poll', () => {
  it('that takes votes says so, and has the button', () => {
    showPoll({});
    render(<PollScreen />, { wrapper: Around });

    expect(screen.getByText(OPEN)).toBeOnTheScreen();
    expect(screen.getByText('Submit my vote')).toBeOnTheScreen();
  });

  it('of one that is away says why once, and not that it is open for voting', () => {
    showPoll({ canVote: false, cannotVoteReason: NO_VOTES });
    render(<PollScreen />, { wrapper: Around });

    expect(screen.getAllByText(NO_VOTES)).toHaveLength(1);
    expect(screen.queryByText(OPEN)).not.toBeOnTheScreen();
    expect(screen.queryByText('Submit my vote')).not.toBeOnTheScreen();
  });

  it('tells somebody who voted why they cannot change it', () => {
    showPoll({ hasVoted: true, canVote: false, cannotVoteReason: NO_VOTES });
    render(<PollScreen />, { wrapper: Around });

    expect(screen.getAllByText(NO_VOTES)).toHaveLength(1);
    expect(screen.queryByText(OPEN)).not.toBeOnTheScreen();
    expect(screen.queryByText('Change my vote')).not.toBeOnTheScreen();
  });

  it('says it once as well when it went away with the page open', async () => {
    jest.spyOn(apiClient, 'post').mockRejectedValue(refused(NO_VOTES));
    showPoll({});
    render(<PollScreen />, { wrapper: Around });

    fireEvent.press(screen.getByText('Yes'));
    fireEvent.press(screen.getByText('Submit my vote'));
    expect(await screen.findByText(NO_VOTES)).toBeOnTheScreen();

    showPoll({ canVote: false, cannotVoteReason: NO_VOTES });
    screen.rerender(<PollScreen />);
    expect(screen.getAllByText(NO_VOTES)).toHaveLength(1);
    expect(screen.queryByText('Submit my vote')).not.toBeOnTheScreen();
  });
});

describe('volunteering', () => {
  it('for one that is away says why, without the button', () => {
    showWork({ canApply: false, cannotApplyReason: NO_HELP });
    render(<OpportunityScreen />, { wrapper: Around });

    expect(screen.getAllByText(NO_HELP)).toHaveLength(1);
    expect(screen.queryByText('Apply to volunteer')).not.toBeOnTheScreen();
  });

  it('puts the form away when it goes away, and keeps what somebody wrote', async () => {
    const wrote = 'I live next door.';
    jest.spyOn(apiClient, 'post').mockRejectedValue(refused(NO_HELP));
    showWork({});
    render(<OpportunityScreen />, { wrapper: Around });

    fireEvent.press(screen.getByText('Apply to volunteer'));
    fireEvent.changeText(screen.getByLabelText(/why/i), wrote);
    fireEvent.press(screen.getByText('Send application'));
    expect(await screen.findByText(NO_HELP)).toBeOnTheScreen();

    showWork({ canApply: false, cannotApplyReason: NO_HELP });
    screen.rerender(<OpportunityScreen />);
    expect(screen.getAllByText(NO_HELP)).toHaveLength(1);
    expect(screen.queryByText('Send application')).not.toBeOnTheScreen();
    expect(screen.queryByDisplayValue(wrote)).not.toBeOnTheScreen();

    showWork({});
    screen.rerender(<OpportunityScreen />);
    expect(screen.getByDisplayValue(wrote)).toBeOnTheScreen();
  });
});

describe('a refused request', () => {
  const requests = [
    {
      what: 'vote',
      detail: NO_VOTES,
      page: communityProgrammeKeys.poll('poll-1'),
      open: () => {
        const { result } = renderHook(() => hooks.useSubmitPollResponse(), { wrapper: Around });
        return () => result.current.mutateAsync({ pollId: 'poll-1', selectedOptionIds: ['yes'] });
      },
    },
    {
      what: 'application',
      detail: NO_HELP,
      page: communityProgrammeKeys.opportunity('work-1'),
      open: () => {
        const { result } = renderHook(() => hooks.useSubmitVolunteerApplication(), { wrapper: Around });
        return () => result.current.mutateAsync({ opportunityId: 'work-1', answers: { why: 'I live next door.' } });
      },
    },
  ];

  it.each(requests)('has the page of the $what read again', async ({ detail, page, open }) => {
    jest.spyOn(apiClient, 'post').mockRejectedValue(refused(detail));
    const readAgain = jest.spyOn(client, 'invalidateQueries');
    const send = open();

    await act(async () => {
      await expect(send()).rejects.toMatchObject({ message: detail });
    });

    expect(readAgain.mock.calls.map(([filter]) => filter?.queryKey)).toEqual([page]);
  });

  // Reading it again would fail too, and a page that cannot be read is replaced by that.
  it.each(requests)('leaves the page of the $what alone when nobody answered', async ({ open }) => {
    jest.spyOn(apiClient, 'post').mockRejectedValue(offline);
    const readAgain = jest.spyOn(client, 'invalidateQueries');
    const send = open();

    await act(async () => {
      await expect(send()).rejects.toThrow();
    });

    expect(readAgain).not.toHaveBeenCalled();
  });
});
