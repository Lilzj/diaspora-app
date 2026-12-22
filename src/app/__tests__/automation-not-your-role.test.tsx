/**
 * Somebody whose role does not let them create a group's automations is told so,
 * and is not sent to build one — 22 Dec 2026.
 *
 * An organisation's organisers may look after its automations: open, pause and
 * delete them. Only its administrators may create one. The platform sends one
 * flag for the first, so an organiser could choose the organisation in the
 * gallery. It then said there were no ready-made automations and offered to build
 * one from scratch, and the builder said there were no triggers. None of it was so.
 *
 * The rule is pinned in `lib/automation/__tests__/authority.test.ts`. This is
 * where it is drawn: the real screens and hooks, on the real API client.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import { useAutomationScopeStore } from '@/store/automation-scope';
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
const CAPABILITIES_URL = '/automations/capabilities';
const ORGANISATIONS_URL = '/communities/organizations/me';

const NOT_YOUR_ROLE =
  'Your role does not let you create automations here. Somebody with the right role can set up a new one.';
const FROM_SCRATCH = 'Build one from scratch';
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

/** The two roles as the platform sends them: the same flags, and one of them the capability. */
const ORGANISER = answered({ canCreateForOrganization: true, canManageOthersAutomations: true });
const ADMINISTRATOR: AutomationAccess = {
  ...ORGANISER,
  canReachMembers: true,
  canNotifyOtherMembers: true,
  grantedCapabilities: [...ORGANISER.grantedCapabilities, 'automations.organization'],
};

const organisation = (organizationId: string, name: string) => ({
  organizationId,
  name,
  role: 'Organizer',
  membershipId: `membership-${name}`,
  isVerified: true,
  capabilities: { organizationId },
});

const never = new Promise<never>(() => undefined);

let mock: MockAdapter;
let client: QueryClient;
/** What the platform says of each organisation. Asked about none, it answers about the member. */
let answers: Record<string, AutomationAccess | Promise<never> | 'failed'>;

beforeEach(() => {
  mockParams = {};
  mockPush.mockClear();
  answers = {};
  mock = new MockAdapter(apiClient);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } });
  mock.onGet(CAPABILITIES_URL).reply(async ({ params }) => {
    const answer = await (params.ownerId && params.ownerKind === 'organization' ? answers[params.ownerId] : answered());
    return answer === 'failed' ? [503] : [200, { data: answer }];
  });
  mock.onGet(ORGANISATIONS_URL).reply(200, { data: [organisation(LAGOS, 'Lagos Alumni')] });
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

afterEach(() => {
  mock.restore();
  // The builder reads the community with a clean-up time of its own, thirty minutes, and Jest would wait for it.
  client.clear();
  useAutomationScopeStore.setState({ organizationId: null });
});

function open(node: React.ReactElement) {
  render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>{node}</NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

const choose = async (scope: string) => fireEvent.press(await screen.findByRole('radio', { name: scope }));

describe('the gallery, for an organisation', () => {
  it('tells an organiser who can create one, and does not offer to build one', async () => {
    answers = { [LAGOS]: ORGANISER };
    open(<AutomationTemplatesScreen />);
    await choose('For an organization');

    expect(await screen.findByText(NOT_YOUR_ROLE)).toBeTruthy();
    expect(screen.queryByText(FROM_SCRATCH)).toBeNull();
    expect(screen.queryByText(/There are no ready-made automations/)).toBeNull();

    // Their own are still theirs to build.
    await choose('For me');
    expect(await screen.findByText(FROM_SCRATCH)).toBeTruthy();
    expect(screen.queryByText(NOT_YOUR_ROLE)).toBeNull();
  });

  it('offers an administrator what it always did', async () => {
    answers = { [LAGOS]: ADMINISTRATOR };
    open(<AutomationTemplatesScreen />);
    await choose('For an organization');

    expect(await screen.findByTestId('automation-template-organization-registrations')).toBeTruthy();
    expect(screen.queryByText(NOT_YOUR_ROLE)).toBeNull();

    fireEvent.press(screen.getByText(FROM_SCRATCH));
    expect(mockPush).toHaveBeenCalledWith('/automation/create?scope=organization');
  });

  it('says nothing of a role the platform has not answered about', async () => {
    mock.onGet(ORGANISATIONS_URL).reply(200, {
      data: [organisation(LAGOS, 'Lagos Alumni'), organisation(ACCRA, 'Accra Club')],
    });
    answers = { [LAGOS]: ORGANISER, [ACCRA]: never };
    open(<AutomationTemplatesScreen />);
    await choose('For an organization');
    expect(await screen.findByText(NOT_YOUR_ROLE)).toBeTruthy();

    act(() => useAutomationScopeStore.setState({ organizationId: ACCRA }));

    expect(await screen.findByText('Checking what you can set up…')).toBeTruthy();
    expect(screen.getByText(FROM_SCRATCH)).toBeTruthy();
    expect(screen.queryByText(NOT_YOUR_ROLE)).toBeNull();
  });
});

describe('the builder, for an organisation', () => {
  beforeEach(() => {
    mockParams = { scope: 'organization' };
  });

  it('tells an organiser who can create one, and shows nothing the platform would refuse', async () => {
    answers = { [LAGOS]: ORGANISER };
    open(<AutomationBuilderScreen />);

    expect(await screen.findByText(NOT_YOUR_ROLE)).toBeTruthy();
    expect(screen.queryByText(/There are no triggers available/)).toBeNull();
    expect(screen.queryByLabelText('Name for this automation')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();
  });

  it('offers an administrator what it always did', async () => {
    answers = { [LAGOS]: ADMINISTRATOR };
    open(<AutomationBuilderScreen />);

    expect(await screen.findByTestId(ORGANISATIONS_TRIGGER)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save as a draft' })).toBeTruthy();
    expect(screen.queryByText(NOT_YOUR_ROLE)).toBeNull();
  });

  it.each([
    ['is being read', never, () => screen.findByLabelText('Loading triggers')],
    ['could not be read', 'failed', () => screen.findByText('We could not check which triggers you can use')],
  ] as const)('is still there, and says nothing of a role, while what they may do %s', async (_state, answer, found) => {
    answers = { [LAGOS]: answer };
    open(<AutomationBuilderScreen />);

    expect(await found()).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save as a draft' })).toBeTruthy();
    expect(screen.queryByText(NOT_YOUR_ROLE)).toBeNull();
  });

  it('does not take an answer about the member for one about an organisation it has not read', async () => {
    let arrive = () => {};
    const read = new Promise<void>((resolve) => (arrive = resolve));
    mock.onGet(ORGANISATIONS_URL).reply(async () => {
      await read;
      return [200, { data: [organisation(LAGOS, 'Lagos Alumni')] }];
    });
    answers = { [LAGOS]: ADMINISTRATOR };
    open(<AutomationBuilderScreen />);

    // Asked about no organisation, the platform has answered, and granted nothing of a group's.
    expect(screen.getByLabelText('Loading triggers')).toBeTruthy();
    await waitFor(() => expect(screen.queryByLabelText('Loading triggers')).toBeNull());
    expect(screen.queryByText(NOT_YOUR_ROLE)).toBeNull();

    arrive();
    expect(await screen.findByTestId(ORGANISATIONS_TRIGGER)).toBeTruthy();
  });
});

describe('the list of automations', () => {
  it('still offers an organiser the organisation, to look after the ones it has', async () => {
    answers = { [LAGOS]: ORGANISER };
    mock.onGet('/automations').reply(200, { data: { items: [], nextCursor: null, totalCount: 0 } });
    open(<AutomationCenterScreen />);

    await choose('For an organization');

    expect(await screen.findByText('For Lagos Alumni')).toBeTruthy();
    await waitFor(() =>
      expect(mock.history.get.some(({ url, params }) => url === '/automations' && params.ownerId === LAGOS)).toBe(true)
    );
  });
});
