/**
 * An automation the platform switched off says why, and what to do about it —
 * 22 Dec 2026.
 *
 * The screen answered every reason with "Fix this and the automation will start
 * working again." and one button, "Open connections". The platform switches an
 * automation off for one reason, that whoever it runs as lost the permission,
 * and no connection has anything to do with it. And "Turn on" said nothing of
 * what it does to a group's automation: from then on it runs under whoever
 * pressed it (Lilzj/diaspora-backend#143).
 *
 * It also offered "Turn on" where the platform refuses it every time: on a
 * finished automation, and to somebody whose role does not allow it.
 *
 * The words are pinned in `lib/automation/__tests__/authority.test.ts`. This is
 * where they are drawn: the real screens and hooks, on the real API client.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import { useCommunityContextStore } from '@/store/community-context';
import {
  noAutomationAccess,
  type AutomationAccess,
  type AutomationDefinition,
  type AutomationOwnerKind,
} from '@/types/automation';
import AutomationDetailScreen from '../automation/[id]';
import AutomationBuilderScreen from '../automation/create';

let mockParams: Record<string, string> = {};
const mockPush = jest.fn();
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useLocalSearchParams: () => mockParams,
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    replace: (...args: unknown[]) => mockReplace(...args),
  },
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads the whole screen through real hooks; it can take
// longer than the default five seconds on a cold run.
jest.setTimeout(30000);

const MEMBER_ID = '01a05770-33f2-7600-8000-0000000000f1';
const AUTOMATION_ID = '01a05770-33f2-7600-8000-0000000000a1';
const DETAIL_URL = `/automations/${AUTOMATION_ID}`;
const CAPABILITIES_URL = '/automations/capabilities';
const OTHER_COMMUNITY = '01a05770-33f2-7600-8000-0000000000c2';

const LOST = 'Whoever turned this on no longer has permission to run it.';
const FINISHED = 'This automation reached the end date you set.';
const SWITCHED_OFF = 'This automation was switched off';
const WILL_RUN = 'This will run whenever its trigger happens.';
const UNDER_YOU = 'If you turn this on, it will run under you. Your role is checked each time it runs.';
const UNDER_YOU_AND_TOLD =
  'If you turn this on, it will run under you. Your role is checked each time it runs, and its “Tell me” messages come to you.';

const TURN_ON = 'Turn this automation on';
const TEST = 'Test this automation';
const NOT_YOUR_ROLE = 'Your role does not let you turn this on. Somebody with the right role can.';

const answered = (granted: Partial<AutomationAccess>): AutomationAccess => ({
  ...noAutomationAccess(),
  provenance: 'server',
  canReachMembers: true,
  canNotifyOtherMembers: true,
  ...granted,
});
const COMMUNITY_ADMIN = answered({ canCreateForCommunity: true, grantedCapabilities: ['automations.community'] });
const MEMBER = answered({ canCreatePersonal: true });

/** As `GET /automations/{id}` sends it. */
function saved(ownerKind: AutomationOwnerKind, over: Partial<AutomationDefinition> = {}): AutomationDefinition {
  const group = ownerKind === 'community';
  return {
    id: AUTOMATION_ID,
    name: 'Welcome new members',
    description: '',
    status: 'DISABLED',
    scope: {
      ownerKind,
      ownerId: group ? 'mu' : MEMBER_ID,
      ownerLabel: group ? 'Mauritians in London' : 'You',
      communityIds: [],
      isCrossCommunity: false,
      countryCodes: [],
      neighbourhoodIds: [],
    },
    source: 'builder',
    templateId: null,
    trigger: { key: group ? 'community.memberJoined' : 'event.startingSoon', parameters: {} },
    conditions: [],
    actions: [{ id: 'a1', key: group ? 'notify.community' : 'notify.self', parameters: {} }],
    schedule: null,
    support: 'CONNECTED',
    gapIds: [],
    createdAt: '2026-12-01T09:00:00Z',
    updatedAt: '2026-12-20T09:00:00Z',
    lastRunAt: '2026-12-20T09:00:00Z',
    nextRunAt: null,
    executionCount: 3,
    lastRunStatus: 'FAILED',
    attentionReason: LOST,
    audit: [],
    isSimulated: false,
    ...over,
  };
}

let mock: MockAdapter;
let client: QueryClient;

beforeEach(() => {
  mockPush.mockClear();
  mockReplace.mockClear();
  mock = new MockAdapter(apiClient);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } });
  mock.onGet('/automations/runs').reply(200, { data: { items: [], nextCursor: null, totalCount: 0 } });
  mock.onGet(`${DETAIL_URL}/audit`).reply(200, { data: [] });
  mockParams = { id: AUTOMATION_ID };
  useConnectivityStore.setState({ isOnline: true, source: 'assumed', lastSuccessAt: null });
  onlineManager.setOnline(true);
  // `status` as well: an unknown status starts the keystore restore on the first
  // request, which finds no session and signs the member out mid-test.
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: MEMBER_ID, accountState: 'DiasporaVerified' } as never,
  });
  useCommunityContextStore.setState({ activeCommunityId: 'mu', selectedCommunityIds: ['mu'] });
});

afterEach(() => {
  mock.restore();
  // The builder reads the community with a clean-up time of its own, thirty minutes, and Jest would wait for it.
  client.clear();
  useCommunityContextStore.setState({ activeCommunityId: null, selectedCommunityIds: [] });
});

function renderScreen(node: React.ReactElement) {
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>{node}</NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

/** `access` is null where the server does not say. */
async function open(automation: AutomationDefinition, access: AutomationAccess | null) {
  mock.onGet(DETAIL_URL).reply(200, { data: automation });
  if (access) mock.onGet(CAPABILITIES_URL).reply(200, { data: access });
  else mock.onGet(CAPABILITIES_URL).reply(503);
  renderScreen(<AutomationDetailScreen />);
  await screen.findByRole('button', { name: 'Delete this automation' });
}

const button = (name: string) => screen.queryByRole('button', { name });
const turnOn = () => screen.getByRole('button', { name: TURN_ON });

/** What this screen said for every reason, and nothing it says now. */
function expectNoConnectionAdvice() {
  expect(screen.queryByText('Open connections')).toBeNull();
  expect(screen.queryByText(/connection/i)).toBeNull();
  expect(screen.queryByText(/start working again/)).toBeNull();
}

describe('an automation the platform switched off', () => {
  it('tells a community’s administrator why, to turn it on, and that it will then run under them', async () => {
    await open(saved('community'), COMMUNITY_ADMIN);

    const detail = `${LOST} To start it again, turn it on. It will then run under you.`;
    expect(await screen.findByText(detail)).toBeTruthy();
    expect(screen.getByText(SWITCHED_OFF)).toBeTruthy();
    // Heard as one thing, with one full stop between its sentences.
    expect(screen.getByLabelText(`${SWITCHED_OFF}. ${detail}`)).toBeTruthy();
    expectNoConnectionAdvice();
  });

  it('stops saying so once they have turned it on', async () => {
    await open(saved('community'), COMMUNITY_ADMIN);
    const on = saved('community', { status: 'ACTIVE', attentionReason: null });
    mock.onPatch(`${DETAIL_URL}/status`).reply(200, { data: { automation: on, cancelledRuns: 0 } });
    mock.onGet(DETAIL_URL).reply(200, { data: on });

    fireEvent.press(turnOn());

    expect(await screen.findByRole('button', { name: 'Pause this automation' })).toBeTruthy();
    expect(JSON.parse(mock.history.patch[0].data)).toMatchObject({ status: 'ACTIVE' });
    expect(screen.queryByText(SWITCHED_OFF)).toBeNull();
    expect(screen.queryByText(UNDER_YOU)).toBeNull();
  });

  it('tells whoever lost the role that somebody who has it can turn it on', async () => {
    await open(saved('community'), answered({}));

    expect(
      await screen.findByText(
        `${LOST} Somebody with the right role can turn it on again, and it will then run under them.`
      )
    ).toBeTruthy();
    expectNoConnectionAdvice();
  });

  it('tells a member about their own that they can turn it on once they have permission', async () => {
    await open(saved('user'), MEMBER);

    expect(
      await screen.findByText('You do not have permission to run it at the moment. Once you do, turn it on again.')
    ).toBeTruthy();
    expect(screen.getByText(SWITCHED_OFF)).toBeTruthy();
    expect(screen.queryByText(/Whoever/)).toBeNull();
    expect(screen.queryByText(/run under/)).toBeNull();
    expectNoConnectionAdvice();
  });

  it('says a finished one is finished, and offers nothing to fix', async () => {
    await open(saved('user', { status: 'EXPIRED', attentionReason: FINISHED }), MEMBER);

    expect(await screen.findByText(FINISHED)).toBeTruthy();
    expect(screen.queryByText(SWITCHED_OFF)).toBeNull();
    expectNoConnectionAdvice();
  });

  it('says what it will do while it can be turned on, and not once it is finished', async () => {
    const served = (key: string) => ({ key, isAvailable: true });
    const catalog = { triggers: [served('event.startingSoon')], conditions: [], actions: [served('notify.self')] };
    mock.onGet('/automations/catalog').reply(200, { data: catalog });

    await open(saved('user'), MEMBER);
    expect(await screen.findByText(WILL_RUN)).toBeTruthy();
    expect(screen.getByText('Works now')).toBeTruthy();

    screen.unmount();
    client.clear();
    await open(saved('user', { status: 'EXPIRED', attentionReason: FINISHED }), MEMBER);
    expect(await screen.findByRole('button', { name: 'Set up a new one' })).toBeTruthy();
    expect(screen.queryByText(WILL_RUN)).toBeNull();
    expect(screen.queryByText('Works now')).toBeNull();
  });
});

describe('a button the platform would refuse', () => {
  it('is not there on a finished one, which opens the builder on the same template instead', async () => {
    const finished = { status: 'EXPIRED', attentionReason: FINISHED, templateId: 'event-reminder' } as const;
    await open(saved('user', finished), MEMBER);

    expect(button(TURN_ON)).toBeNull();
    expect(screen.getByText('A finished automation cannot be turned on again. You can set up a new one.')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Set up a new one' }));
    expect(mockPush).toHaveBeenCalledWith('/automation/create?scope=user&template=event-reminder');
  });

  it('names the group a finished one belongs to, which need not be the one the app is showing', async () => {
    const other = saved('community', { status: 'EXPIRED', attentionReason: FINISHED });
    await open({ ...other, scope: { ...other.scope, ownerId: OTHER_COMMUNITY } }, COMMUNITY_ADMIN);

    fireEvent.press(screen.getByRole('button', { name: 'Set up a new one' }));
    expect(mockPush).toHaveBeenCalledWith(`/automation/create?scope=community&group=${OTHER_COMMUNITY}`);
  });

  it('is not there for somebody whose role does not let them, and says who can', async () => {
    await open(saved('community', { status: 'PAUSED', attentionReason: null }), answered({}));

    expect(await screen.findByText(NOT_YOUR_ROLE)).toBeTruthy();
    expect(button(TURN_ON)).toBeNull();
    expect(button(TEST)).toBeNull();
    expect(screen.queryByText(/run under you/)).toBeNull();
  });

  it('is not explained twice when that is why it was switched off', async () => {
    await open(saved('community'), answered({}));

    await waitFor(() => expect(button(TURN_ON)).toBeNull());
    expect(screen.getByText(/Somebody with the right role can turn it on again/)).toBeTruthy();
    expect(screen.queryByText(NOT_YOUR_ROLE)).toBeNull();
  });

  it('is still there while the platform has not said', async () => {
    await open(saved('community', { status: 'PAUSED', attentionReason: null }), null);
    await waitFor(() => expect(client.isFetching()).toBe(0));

    expect(mock.history.get.some((request) => request.url === CAPABILITIES_URL)).toBe(true);
    expect(button(TURN_ON)).toBeTruthy();
    expect(button(TEST)).toBeTruthy();
  });

  it('says it was refused, for want of a role, when it was still there', async () => {
    const refusal = {
      code: 'automation.scope_forbidden',
      detail: 'You do not have a role that lets you create automations for this community.',
    };
    await open(saved('community', { status: 'PAUSED', attentionReason: null }), null);
    mock.onPost('/automations/simulate').reply(403, refusal);
    mock.onPatch(`${DETAIL_URL}/status`).reply(403, refusal);

    // "Test" said nothing at all, and "Turn on" sent them to their phone's settings.
    for (const name of [TEST, TURN_ON]) {
      fireEvent.press(screen.getByRole('button', { name }));

      expect(await screen.findByText('You do not have permission to do this.')).toBeTruthy();
      expect(screen.queryByText(/device settings/)).toBeNull();
    }
    // Both by the platform, and not by this screen.
    expect(mock.history.post.map(({ url }) => url)).toContain('/automations/simulate');
    expect(mock.history.patch).toHaveLength(1);
  });

  it('stays at the limit of automations that can be on, and says what to do', async () => {
    await open(saved('user', { status: 'PAUSED', attentionReason: null }), MEMBER);
    mock.onPatch(`${DETAIL_URL}/status`).reply(400, { code: 'automation.too_many_active' });

    fireEvent.press(turnOn());

    expect(await screen.findByText('Pause one to turn this on.')).toBeTruthy();
    expect(button(TURN_ON)).toBeTruthy();
  });
});

describe('the button that turns a group’s automation on', () => {
  it.each(['PAUSED', 'DRAFT', 'DISABLED'] as const)('says it will run under you, when it is %s', async (status) => {
    await open(saved('community', { status, attentionReason: status === 'DISABLED' ? LOST : null }), COMMUNITY_ADMIN);

    expect(screen.getByText(UNDER_YOU)).toBeTruthy();
    // And to somebody who goes straight to the button.
    expect(turnOn().props.accessibilityHint).toBe(UNDER_YOU);
  });

  it('says who its “Tell me” messages go to, when it sends any', async () => {
    const actions = [{ id: 'a1', key: 'notify.self', parameters: {} }];
    await open(saved('community', { status: 'PAUSED', attentionReason: null, actions }), COMMUNITY_ADMIN);

    expect(screen.getByText(UNDER_YOU_AND_TOLD)).toBeTruthy();
  });

  it('says nothing beside Pause', async () => {
    await open(saved('community', { status: 'ACTIVE', attentionReason: null }), COMMUNITY_ADMIN);

    const pause = screen.getByRole('button', { name: 'Pause this automation' });
    expect(screen.queryByText(/run under you/)).toBeNull();
    expect(pause.props.accessibilityHint).toBeUndefined();
  });

  it('says nothing on a member’s own', async () => {
    await open(saved('user', { status: 'PAUSED', attentionReason: null }), MEMBER);

    expect(turnOn().props.accessibilityHint).toBeUndefined();
    expect(screen.queryByText(/run under you/)).toBeNull();
  });
});

describe('the builder, which turns one on as it saves', () => {
  const build = (params: Record<string, string>, access: AutomationAccess) => {
    mockParams = params;
    mock.onGet(CAPABILITIES_URL).reply(200, { data: access });
    renderScreen(<AutomationBuilderScreen />);
  };

  it('says a community’s will run under you, beside “Save and turn on”', async () => {
    build({ template: 'welcome-new-members', scope: 'community' }, COMMUNITY_ADMIN);

    const save = await screen.findByRole('button', { name: 'Save and turn on' });
    expect(screen.getByText(UNDER_YOU)).toBeTruthy();
    expect(save.props.accessibilityHint).toBe(UNDER_YOU);
  });

  it('says nothing beside “Save as a draft”, which turns nothing on', async () => {
    build({ template: 'welcome-new-members', scope: 'community' }, answered({}));

    await waitFor(() => expect(mock.history.get.some((request) => request.url === CAPABILITIES_URL)).toBe(true));
    expect(await screen.findByRole('button', { name: 'Save as a draft' })).toBeTruthy();
    expect(screen.queryByText(/run under you/)).toBeNull();
  });

  it('saves it for the community the way in names, not the one the app is showing', async () => {
    const made = saved('community', { id: 'made', status: 'ACTIVE', attentionReason: null });
    mock.onPost('/automations').reply(200, { data: made });
    mock.onPatch('/automations/made/status').reply(200, { data: { automation: made, cancelledRuns: 0 } });
    build({ template: 'welcome-new-members', scope: 'community', group: OTHER_COMMUNITY }, COMMUNITY_ADMIN);

    fireEvent.press(await screen.findByRole('button', { name: 'Save and turn on' }));

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/automation/made'));
    const sent = mock.history.post.find((request) => request.url === '/automations');
    expect(JSON.parse(sent?.data).scope).toMatchObject({ ownerKind: 'community', ownerId: OTHER_COMMUNITY });
  });

  it('says nothing for a member’s own', async () => {
    build({ template: 'event-reminder' }, MEMBER);

    expect(await screen.findByRole('button', { name: 'Save and turn on' })).toBeTruthy();
    expect(screen.queryByText(/run under you/)).toBeNull();
  });
});
