/**
 * Somebody creating an automation is told which organisation it is for, and what
 * they chose on the list comes with them — 23 Dec 2026.
 *
 * "Create an automation" always opened the ready-made ones on "For me", so
 * somebody looking at their organisation's was offered personal ones and could
 * set one up without noticing. With the organisation chosen there, neither that
 * screen nor the builder said which one it was for. And until the member's
 * organisations had been read, the builder asked the platform about no
 * organisation, took its answer about the member for one about the group, and said
 * there were no triggers.
 *
 * The list also offered every organisation somebody belongs to. Choosing one they
 * only belong to gave a refused list, with a "Try again" that could not work and
 * nothing left to go back to their own with.
 *
 * The real screens and hooks, on the real API client. The addresses are pinned in
 * `lib/automation/__tests__/addresses.test.ts`.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, render, screen, waitFor, waitForElementToBeRemoved } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { clearCommunityPersistence, writeCommunityContext } from '@/lib/community/persistence';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import { useAutomationScopeStore } from '@/store/automation-scope';
import { useCommunityContextStore } from '@/store/community-context';
import { noAutomationAccess, type AutomationAccess } from '@/types/automation';
import AutomationBuilderScreen from '../automation/create';
import AutomationCenterScreen from '../automation/index';
import AutomationTemplatesScreen from '../automation/templates';

let mockParams: Record<string, string> = {};
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useLocalSearchParams: () => mockParams,
  router: { push: (...args: unknown[]) => mockPush(...args) },
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads the whole screen through real hooks; it can take
// longer than the default five seconds on a cold run.
jest.setTimeout(30000);

const MEMBER_ID = '01a05770-33f2-7600-8000-0000000000f1';
const LAGOS = '01a05770-33f2-7600-8000-0000000000b1';
const ACCRA = '01a05770-33f2-7600-8000-0000000000b2';
const ABUJA = '01a05770-33f2-7600-8000-0000000000b3';
const KUMASI = '01a05770-33f2-7600-8000-0000000000b4';
const TEMA = '01a05770-33f2-7600-8000-0000000000b5';
const LONDON = '01a05770-33f2-7600-8000-0000000000c1';
const CAPABILITIES_URL = '/automations/capabilities';
const ORGANISATIONS_URL = '/communities/organizations/me';

const FOR_ME = 'For me';
const FOR_AN_ORGANISATION = 'For an organization';
const FROM_SCRATCH = 'Build one from scratch';
const NOT_YOUR_ROLE = /^Your role does not let you create automations here\./;
const NO_TRIGGERS = /There are no triggers available/;
const NONE_READY_MADE = /There are no ready-made automations/;
const LOADING = 'Loading your organizations';
const UNCHECKED = 'We could not check which organizations you help run';
const RUNS_NONE = 'You do not help run an organization';
const ORGANISATIONS_TEMPLATE = 'automation-template-organization-registrations';
const ORGANISATIONS_TRIGGER = 'automation-trigger-option-organization.memberJoined';

/** What the platform sends of every member's own, whichever scope it was asked about. */
const answered = (granted: Partial<AutomationAccess> = {}): AutomationAccess => ({
  ...noAutomationAccess(),
  provenance: 'server',
  canViewAutomations: true,
  canCreatePersonal: true,
  grantedCapabilities: ['automations.financial', 'automations.location', 'automations.seller'],
  ...granted,
});
const NOTHING_HERE = answered();
const ORGANISER = answered({ canCreateForOrganization: true, canManageOthersAutomations: true });
const runsGroup = (kind: 'community' | 'organization', granted: Partial<AutomationAccess>) =>
  answered({
    ...granted,
    canManageOthersAutomations: true,
    canReachMembers: true,
    canNotifyOtherMembers: true,
    grantedCapabilities: [...NOTHING_HERE.grantedCapabilities, `automations.${kind}`],
  });
const ADMINISTRATOR = runsGroup('organization', { canCreateForOrganization: true });
const COMMUNITY_ADMINISTRATOR = runsGroup('community', { canCreateForCommunity: true });

/** One of a member's organisations as the platform lists them, with what the role gives there. */
function organisation(organizationId: string, name: string, role: 'Organizer' | 'Moderator' | 'Member' = 'Organizer') {
  const organizes = role === 'Organizer';
  const moderates = organizes || role === 'Moderator';
  return {
    organizationId,
    name,
    role,
    membershipId: `membership-${name}`,
    isVerified: true,
    capabilities: {
      organizationId,
      role,
      canManageMembers: false,
      canApproveMembers: false,
      canManageTiers: false,
      canManageEvents: organizes,
      canManageCampaigns: false,
      canManageVolunteers: organizes,
      canManagePolls: moderates,
      canPublishAnnouncements: moderates,
      canViewAnalytics: organizes,
      canViewFinancials: false,
    },
  };
}

const never = new Promise<never>(() => undefined);

let mock: MockAdapter;
let client: QueryClient;
/** What the platform says of each group. Asked about none, it answers about the member. */
let answers: Record<string, AutomationAccess | Promise<never> | 'failed'>;

beforeEach(() => {
  mockParams = {};
  mockPush.mockClear();
  answers = {};
  mock = new MockAdapter(apiClient);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } });
  mock.onGet(CAPABILITIES_URL).reply(async ({ params }) => {
    const answer = await ((params.ownerKind !== 'user' && answers[params.ownerId]) || NOTHING_HERE);
    return answer === 'failed' ? [503] : [200, { data: answer }];
  });
  mock.onGet('/automations').reply(200, { data: { items: [], nextCursor: null, totalCount: 0 } });
  belongsTo(organisation(LAGOS, 'Lagos Alumni'));
  useConnectivityStore.setState({ isOnline: true, source: 'assumed', lastSuccessAt: null });
  onlineManager.setOnline(true);
  // `status` as well: an unknown status starts the keystore restore on the first
  // request, which finds no session and signs the member out mid-test.
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: MEMBER_ID, accountState: 'DiasporaVerified' } as never,
  });
});

afterEach(async () => {
  mock.restore();
  // The community is read with a clean-up time of its own, thirty minutes, and Jest would wait for it.
  client.clear();
  useAutomationScopeStore.setState({ organizationId: null });
  // As the app starts, and not `reset()`: signing out leaves nothing saved to read.
  useCommunityContextStore.setState(useCommunityContextStore.getInitialState());
  await clearCommunityPersistence();
});

function belongsTo(...organisations: ReturnType<typeof organisation>[]) {
  mock.onGet(ORGANISATIONS_URL).reply(200, { data: organisations });
}

const inTheApp = (node: React.ReactElement) => (
  <QueryClientProvider client={client}>
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <NotificationProvider>{node}</NotificationProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  </QueryClientProvider>
);
const open = (node: React.ReactElement) => render(inTheApp(node));

const choice = (name: string) => screen.findByRole('radio', { name });
const chosen = (name: string) => screen.findByRole('radio', { name, checked: true });
const choose = async (name: string) => fireEvent.press(await choice(name));

/** The groups of a kind the platform was asked about. Undefined is a group nobody named. */
const askedAbout = (ownerKind: 'community' | 'organization') =>
  mock.history.get
    .filter(({ url, params }) => url === CAPABILITIES_URL && params.ownerKind === ownerKind)
    .map(({ params }) => params.ownerId);

describe('“Create an automation”, on the list', () => {
  it.each([
    [FOR_ME, 'user'],
    [FOR_AN_ORGANISATION, 'organization'],
  ])('opens the ready-made ones on “%s” when the list is showing those', async (name, kind) => {
    answers = { [LAGOS]: ADMINISTRATOR };
    open(<AutomationCenterScreen />);
    await choose(name);

    fireEvent.press(await screen.findByRole('button', { name: 'Create an automation' }));

    expect(mockPush).toHaveBeenCalledWith(`/automation/templates?scope=${kind}`);
  });

  it('takes the organisation chosen there with it', async () => {
    belongsTo(organisation(LAGOS, 'Lagos Alumni'), organisation(ACCRA, 'Accra Club'));
    answers = { [LAGOS]: ADMINISTRATOR, [ACCRA]: ADMINISTRATOR };
    open(<AutomationCenterScreen />);
    await choose(FOR_AN_ORGANISATION);
    await choose('Accra Club');
    screen.unmount();

    mockParams = { scope: 'organization' };
    open(<AutomationTemplatesScreen />);

    expect(await chosen('Accra Club')).toBeTruthy();
    // Its chip can start out of sight, in a row that scrolls. The header cannot.
    expect(screen.getByText('For Accra Club')).toBeTruthy();
  });
});

describe('the ready-made ones', () => {
  it('open on the choice in their address, and then follow the member', async () => {
    answers = { [LAGOS]: ADMINISTRATOR };
    // On a cold link the address arrives a render late.
    open(<AutomationTemplatesScreen />);
    mockParams = { scope: 'organization' };
    screen.rerender(inTheApp(<AutomationTemplatesScreen />));

    expect(await chosen(FOR_AN_ORGANISATION)).toBeTruthy();
    expect(await screen.findByTestId(ORGANISATIONS_TEMPLATE)).toBeTruthy();

    await choose(FOR_ME);
    expect(await chosen(FOR_ME)).toBeTruthy();
    expect(screen.queryByTestId(ORGANISATIONS_TEMPLATE)).toBeNull();
    expect(screen.queryByText(/Lagos Alumni/)).toBeNull();
  });

  it.each(['platform', 'anybody'])('open on “For me” when their address says %s', async (scope) => {
    answers = { [LAGOS]: ADMINISTRATOR };
    mockParams = { scope };
    open(<AutomationTemplatesScreen />);

    expect(await chosen(FOR_ME)).toBeTruthy();
  });

  it('name the organisation, and open the builder for it by id', async () => {
    answers = { [LAGOS]: ADMINISTRATOR };
    mockParams = { scope: 'organization' };
    open(<AutomationTemplatesScreen />);

    expect(await screen.findByText('For Lagos Alumni')).toBeTruthy();
    // One is not a choice, so it is not offered as one.
    expect(screen.queryByRole('radio', { name: 'Lagos Alumni' })).toBeNull();

    fireEvent.press(await screen.findByTestId(ORGANISATIONS_TEMPLATE));
    expect(mockPush).toHaveBeenLastCalledWith(
      `/automation/create?scope=organization&group=${LAGOS}&template=organization-registrations`
    );
  });

  it('let somebody who helps run several change which one', async () => {
    belongsTo(organisation(LAGOS, 'Lagos Alumni'), organisation(ACCRA, 'Accra Club'));
    answers = { [LAGOS]: ADMINISTRATOR, [ACCRA]: ADMINISTRATOR };
    mockParams = { scope: 'organization' };
    open(<AutomationTemplatesScreen />);
    expect(await chosen('Lagos Alumni')).toBeTruthy();

    await choose('Accra Club');
    expect(await chosen('Accra Club')).toBeTruthy();
    expect(screen.getByText('For Accra Club')).toBeTruthy();

    fireEvent.press(screen.getByText(FROM_SCRATCH));
    expect(mockPush).toHaveBeenLastCalledWith(`/automation/create?scope=organization&group=${ACCRA}`);
  });

  it('say so to somebody who helps run no organisation, and let them back to their own', async () => {
    belongsTo();
    mockParams = { scope: 'organization' };
    open(<AutomationTemplatesScreen />);

    expect(await screen.findByText(RUNS_NONE)).toBeTruthy();
    expect(screen.queryByText(NONE_READY_MADE)).toBeNull();
    expect(screen.queryByText('Checking what you can set up…')).toBeNull();
    expect(screen.queryByText(FROM_SCRATCH)).toBeNull();

    await choose(FOR_ME);
    expect(await screen.findByText(FROM_SCRATCH)).toBeTruthy();
    expect(screen.queryByText(RUNS_NONE)).toBeNull();
  });
});

describe('the organisations there are to choose between', () => {
  it('are those they may act for, not every one they belong to', async () => {
    belongsTo(
      organisation(LAGOS, 'Lagos Alumni'),
      organisation(KUMASI, 'Kumasi Union'),
      organisation(ACCRA, 'Accra Club', 'Moderator'),
      organisation(TEMA, 'Tema Friends'),
      organisation(ABUJA, 'Abuja Circle', 'Member')
    );
    // A moderator may not, and only the platform's answer says so. One that failed is not a no,
    // and one still on its way is not a yes: it would be offered, and then be gone.
    answers = { [LAGOS]: ORGANISER, [KUMASI]: 'failed', [ACCRA]: NOTHING_HERE, [TEMA]: never };
    open(<AutomationCenterScreen />);
    await choose(FOR_AN_ORGANISATION);

    expect(await choice('Kumasi Union')).toBeTruthy();
    expect(await chosen('Lagos Alumni')).toBeTruthy();
    expect(screen.getByText('For Lagos Alumni')).toBeTruthy();
    await waitFor(() => expect(askedAbout('organization')).toEqual(expect.arrayContaining([ACCRA, TEMA])));
    expect(screen.queryByText(/Accra Club/)).toBeNull();
    expect(screen.queryByText(/Tema Friends/)).toBeNull();
    expect(screen.queryByText(/Abuja Circle/)).toBeNull();
    // The list of organisations says they run nothing in this one, so it is not asked about.
    expect(askedAbout('organization')).not.toContain(ABUJA);
  });

  it('keep the one on the screen when they may no longer act for it, with a way to the others', async () => {
    belongsTo(organisation(LAGOS, 'Lagos Alumni'), organisation(ACCRA, 'Accra Club'));
    answers = { [LAGOS]: ORGANISER, [ACCRA]: ORGANISER };
    open(<AutomationCenterScreen />);
    await choose(FOR_AN_ORGANISATION);
    await choose('Accra Club');
    expect(await chosen('Accra Club')).toBeTruthy();

    answers = { [LAGOS]: ORGANISER, [ACCRA]: NOTHING_HERE };
    act(() => {
      void client.refetchQueries();
    });

    // Not `waitFor` with `toBeNull`: one look that still finds it prints it, which takes longer than the whole wait.
    await waitForElementToBeRemoved(() => screen.queryByRole('radio', { name: FOR_AN_ORGANISATION }));
    expect(await chosen('Accra Club')).toBeTruthy();
    expect(await choice('Lagos Alumni')).toBeTruthy();
    // "For an organization" is gone with the role, and their own are still theirs to go back to.
    expect(await choice(FOR_ME)).toBeTruthy();
  });
});

describe('the builder', () => {
  it('names the organisation it is for', async () => {
    belongsTo(organisation(LAGOS, 'Lagos Alumni'), organisation(ACCRA, 'Accra Club'));
    answers = { [ACCRA]: ADMINISTRATOR };
    mockParams = { scope: 'organization', group: ACCRA };
    open(<AutomationBuilderScreen />);

    expect(await screen.findByText('For Accra Club')).toBeTruthy();
    expect(await screen.findByTestId(ORGANISATIONS_TRIGGER)).toBeTruthy();
    expect(screen.queryByText(/Lagos Alumni/)).toBeNull();
  });

  it('names it to somebody whose role does not let them, too', async () => {
    answers = { [LAGOS]: ORGANISER };
    mockParams = { scope: 'organization', group: LAGOS };
    open(<AutomationBuilderScreen />);

    expect(await screen.findByText(NOT_YOUR_ROLE)).toBeTruthy();
    expect(await screen.findByText('For Lagos Alumni')).toBeTruthy();
  });

  it('says it is for one, and draws no id, while it has no name for it', async () => {
    mock.onGet(ORGANISATIONS_URL).reply(() => never);
    answers = { [ACCRA]: ADMINISTRATOR };
    mockParams = { scope: 'organization', group: ACCRA };
    open(<AutomationBuilderScreen />);

    // Named in the address, so there is nothing to wait for but the name.
    expect(await screen.findByTestId(ORGANISATIONS_TRIGGER)).toBeTruthy();
    expect(screen.getByText(FOR_AN_ORGANISATION)).toBeTruthy();
    expect(screen.queryByText(new RegExp(ACCRA))).toBeNull();
    expect(screen.queryByText(/Your organization/)).toBeNull();
  });

  it('says nothing of the sort on a member’s own', async () => {
    open(<AutomationBuilderScreen />);

    expect(await screen.findByTestId('automation-trigger-picker')).toBeTruthy();
    expect(screen.queryByText(/^For /)).toBeNull();
  });

  it('is loading until their organisations have been read, and asks nothing about none', async () => {
    let arrive = () => {};
    const read = new Promise<void>((resolve) => (arrive = resolve));
    mock.onGet(ORGANISATIONS_URL).reply(async () => {
      await read;
      return [200, { data: [organisation(LAGOS, 'Lagos Alumni')] }];
    });
    answers = { [LAGOS]: ADMINISTRATOR };
    mockParams = { scope: 'organization' };
    open(<AutomationBuilderScreen />);

    expect(await screen.findByLabelText(LOADING)).toBeTruthy();
    expect(screen.queryByText(NO_TRIGGERS)).toBeNull();
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();
    expect(screen.queryByText(NOT_YOUR_ROLE)).toBeNull();

    arrive();
    expect(await screen.findByTestId(ORGANISATIONS_TRIGGER)).toBeTruthy();
    expect(screen.getByText('For Lagos Alumni')).toBeTruthy();
    expect(askedAbout('organization')).toEqual([LAGOS]);
  });

  it('says it could not check when that read fails, offers Try again, then opens', async () => {
    mock.onGet(ORGANISATIONS_URL).networkError();
    answers = { [LAGOS]: ADMINISTRATOR };
    mockParams = { scope: 'organization' };
    open(<AutomationBuilderScreen />);

    expect(await screen.findByText(UNCHECKED)).toBeTruthy();
    expect(screen.queryByText(RUNS_NONE)).toBeNull();
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();

    belongsTo(organisation(LAGOS, 'Lagos Alumni'));
    fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByTestId(ORGANISATIONS_TRIGGER)).toBeTruthy();
  });

  it('says so to somebody who helps run no organisation, and what they can do', async () => {
    belongsTo();
    mockParams = { scope: 'organization' };
    open(<AutomationBuilderScreen />);

    expect(await screen.findByText(RUNS_NONE)).toBeTruthy();
    expect(screen.queryByText(NO_TRIGGERS)).toBeNull();
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();

    fireEvent.press(screen.getByText('Register an organization'));
    expect(mockPush).toHaveBeenCalledWith('/community-life/org/create');
  });
});

describe('a community', () => {
  const named = () =>
    mock.onGet(`/communities/${LONDON}`).reply(200, {
      data: {
        id: LONDON,
        slug: 'mauritians-in-london',
        name: 'Mauritians in London',
        type: 'Country',
        status: 'Active',
        visibility: 'Public',
      },
    });

  beforeEach(() => {
    mock.onGet('/communities').reply(200, { data: { items: [], nextCursor: null, totalCount: 0 } });
    answers = { [LONDON]: COMMUNITY_ADMINISTRATOR };
  });

  it('is named by the builder', async () => {
    named();
    mockParams = { scope: 'community', group: LONDON };
    open(<AutomationBuilderScreen />);

    expect(await screen.findByText('For Mauritians in London')).toBeTruthy();
  });

  it('is named by the ready-made ones, which open the builder for it by id', async () => {
    named();
    useCommunityContextStore.setState({ activeCommunityId: LONDON, isHydrated: true });
    mockParams = { scope: 'community' };
    open(<AutomationTemplatesScreen />);

    expect(await screen.findByText('For Mauritians in London')).toBeTruthy();

    fireEvent.press(await screen.findByText(FROM_SCRATCH));
    expect(mockPush).toHaveBeenCalledWith(`/automation/create?scope=community&group=${LONDON}`);
  });

  it('is never named by its id when this member cannot read its name', async () => {
    mock.onGet(`/communities/${LONDON}`).reply(404);
    mockParams = { scope: 'community', group: LONDON };
    open(<AutomationBuilderScreen />);

    await waitFor(() => expect(mock.history.get.some(({ url }) => url === `/communities/${LONDON}`)).toBe(true));
    expect(await screen.findByTestId('automation-trigger-picker')).toBeTruthy();
    expect(screen.getByText('For a community')).toBeTruthy();
    expect(screen.queryByText(new RegExp(LONDON))).toBeNull();
  });

  it('is the one this phone last showed, once that has been read', async () => {
    named();
    await writeCommunityContext({
      activeCommunityId: LONDON,
      mode: 'SELECTED_COMMUNITY',
      selectedCommunityIds: [],
      recentCommunityIds: [],
    });
    mockParams = { scope: 'community' };
    open(<AutomationBuilderScreen />);

    expect(await screen.findByText('For Mauritians in London')).toBeTruthy();
    expect(await screen.findByTestId('automation-trigger-picker')).toBeTruthy();
    expect(askedAbout('community')).toEqual([LONDON]);
  });

  it('has to be chosen first, and nothing is asked about none', async () => {
    mockParams = { scope: 'community' };
    open(<AutomationBuilderScreen />);

    expect(await screen.findByText('Choose a community first')).toBeTruthy();
    expect(screen.queryByText(NO_TRIGGERS)).toBeNull();
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();
    expect(askedAbout('community')).toEqual([]);
  });
});
