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
 * And its card asked the builder's question, whether the reader may set this up, so
 * it told somebody without the role that a running one had things to finish before it
 * could be switched on (23 Dec 2026).
 *
 * And one tap on "Pause" stopped it, also for somebody who could not turn it on again
 * and read so only afterwards (23 Dec 2026).
 *
 * The words are pinned in `lib/automation/__tests__/`, by `authority.test.ts` and
 * `saved-preview.test.ts`. This is where they are drawn: the real screens and hooks,
 * on the real API client.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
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
const AUDIENCE_URL = '/automations/audience';
const PREFERENCES_URL = '/notifications/preferences';
const OTHER_COMMUNITY = '01a05770-33f2-7600-8000-0000000000c2';

/** Below ten people the server gives its sentence and keeps the number to itself. */
const SMALL = {
  kind: 'community',
  estimatedRecipients: null,
  provenance: 'server',
  description: 'Fewer than 10 people. Fewer than ten members.',
  serverSideFilters: ['Notification preferences'],
};

const LOST = 'Whoever turned this on no longer has permission to run it.';
const FINISHED = 'This automation reached the end date you set.';
const SWITCHED_OFF = 'This automation was switched off';
const WILL_RUN = 'This will run whenever its trigger happens.';
const ONCE_ON = 'Once it is turned on, this will run whenever its trigger happens.';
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
      communityIds: group ? ['mu'] : [],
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

  it('says what it will do once it is turned on, and only what it did once it is finished', async () => {
    const reach = { kind: 'community', estimatedRecipients: 1200, provenance: 'server', serverSideFilters: [] };
    mock.onPost(AUDIENCE_URL).reply(200, { data: { ...reach, description: 'About 1,200 members.' } });

    await open(saved('community'), COMMUNITY_ADMIN);
    expect(await screen.findByText('About 1,200 members.')).toBeTruthy();
    for (const words of [ONCE_ON, 'Works now', 'What this needs']) expect(screen.getByText(words)).toBeTruthy();

    screen.unmount();
    client.clear();
    await open(saved('community', { status: 'EXPIRED', attentionReason: FINISHED }), COMMUNITY_ADMIN);
    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(screen.getByText('What this does')).toBeTruthy();
    for (const words of [/whenever its trigger happens/, 'Works now', 'What this needs', 'Who this reaches']) {
      expect(screen.queryByText(words)).toBeNull();
    }
  });
});

describe('the card, which says what is true of the automation', () => {
  const running = () => saved('community', { status: 'ACTIVE', attentionReason: null });

  /** What it said of a running automation that was about whoever was reading, or an answer still to come. */
  const NOT_ABOUT_IT = [
    /before this can be switched on/,
    /do not have permission/,
    /nobody for this to reach/,
    /you have not added/,
    'Only you',
    'Who this reaches',
    'Waiting on Diaspora',
    'Coming',
  ];

  it.each([
    ['somebody without the role', answered({ canReachMembers: false, canNotifyOtherMembers: false }), 403],
    ['its administrator, when nothing else could be read', null, 503],
  ])('says that a running one will run, to %s', async (_, access, audienceStatus) => {
    mock.onPost(AUDIENCE_URL).reply(audienceStatus);
    await open(running(), access);

    // Once before anything has answered, and once when everything has, or has failed.
    for (const answers of ['before', 'after']) {
      if (answers === 'after') await waitFor(() => expect(client.isFetching()).toBe(0));

      for (const words of [WILL_RUN, 'Works now', 'Always — it has no conditions.']) {
        expect(screen.getByText(words)).toBeTruthy();
      }
      for (const words of NOT_ABOUT_IT) expect(screen.queryByText(words)).toBeNull();
    }
    expect(mock.history.post.map(({ url }) => url)).toContain(AUDIENCE_URL);
  });

  it('says that a small community is small, in the server’s words', async () => {
    mock.onPost(AUDIENCE_URL).reply(200, { data: SMALL });
    await open(running(), COMMUNITY_ADMIN);

    expect(await screen.findByText(SMALL.description)).toBeTruthy();
    expect(screen.getByLabelText(`This reaches ${SMALL.description}`)).toBeTruthy();
    expect(screen.queryByText('Not known yet')).toBeNull();
  });

  it('does not say that a push to its creator goes to everybody who follows them', async () => {
    const followers = { ...SMALL, kind: 'followers', estimatedRecipients: 340, description: 'About 340 people who follow you.' };
    mock.onPost(AUDIENCE_URL).reply(200, { data: followers });
    const actions = [{ id: 'a1', key: 'notify.push', parameters: {} }];
    await open(saved('creator', { status: 'ACTIVE', attentionReason: null, actions }), answered({ canCreateForCreator: true }));
    await waitFor(() => expect(client.isFetching()).toBe(0));

    expect(screen.getAllByText('Send me a push notification').length).toBeGreaterThan(0);
    expect(screen.queryByText('Who this reaches')).toBeNull();
  });

  it('does not say that a running one is not running, on a phone with no connection', async () => {
    await open(running(), COMMUNITY_ADMIN);
    await waitFor(() => expect(client.isFetching()).toBe(0));

    act(() => useConnectivityStore.setState({ isOnline: false }));

    expect(screen.getByText(WILL_RUN)).toBeTruthy();
    expect(screen.queryByText(/not running yet/)).toBeNull();
  });

  it('leaves it to the line below to say, once, that somebody may not turn it on', async () => {
    await open(saved('community', { status: 'PAUSED', attentionReason: null }), answered({ canReachMembers: false }));

    expect(await screen.findByText(NOT_YOUR_ROLE)).toBeTruthy();
    expect(screen.getAllByText(/\brole\b|permission/)).toHaveLength(1);
    expect(screen.getByText(ONCE_ON)).toBeTruthy();
  });

  it('still says what stands in the way of a member’s own', async () => {
    const trigger = { key: 'location.enteredArea', parameters: {} };
    mock.onGet('/location/me/presence').reply(200, { data: { enabled: false } });
    const access = answered({ canCreatePersonal: true, grantedCapabilities: ['automations.location'] });
    await open(saved('user', { status: 'PAUSED', attentionReason: null, trigger }), access);

    expect(await screen.findByText(/and that is off/)).toBeTruthy();
    expect(button('Use my location while the app is open')).toBeTruthy();
    expect(turnOn()).toBeTruthy();
  });

  it('says a member’s notifications are off only when it has read that they are', async () => {
    const actions = [{ id: 'a1', key: 'notify.push', parameters: {} }];
    const own = saved('user', { status: 'ACTIVE', attentionReason: null, actions });
    const off = 'Push notifications is switched off';

    mock.onGet(PREFERENCES_URL).reply(503);
    await open(own, MEMBER);
    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(screen.queryByText(off)).toBeNull();
    expect(button('Set up push')).toBeNull();

    screen.unmount();
    client.clear();
    const settings = { inApp: true, push: false, email: true, categories: [], communication: { quietHoursEnabled: false } };
    mock.onGet(PREFERENCES_URL).reply(200, { data: settings });
    await open(own, MEMBER);
    expect(await screen.findByText(off)).toBeTruthy();
    expect(button('Set up push')).toBeTruthy();
  });
});

describe('one with a step that Diaspora leaves out', () => {
  const steps = (...keys: string[]) => keys.map((key) => ({ id: key, key, parameters: {} }));
  const own = (over: Partial<AutomationDefinition>) => saved('user', { attentionReason: null, ...over });
  /** What said that the step was ready, or that it was coming. */
  const PROMISES = ['Works now', 'Waiting on Diaspora', 'Coming', 'Calendar', /Diaspora [^.]*\byet\b/, /still building/];

  // The step is called available until the server is released that says it is not.
  describe.each([
    ['calls it available', true],
    ['says that it is not', false],
  ])('where the server %s', (_, isAvailable) => {
    beforeEach(() => {
      const actions = ['calendar.addEvent', 'calendar.updateEvent'].map((key) => ({
        key, domain: 'events', isAvailable, unavailableReason: null, requiredCapability: null, allowedOwners: null,
      }));
      mock.onGet('/automations/catalog').reply(200, { data: { triggers: [], conditions: [], actions } });
    });
    const asSent = (part: string, support: AutomationDefinition['support']) =>
      isAvailable ? {} : { support, gapIds: [part] };

    it('says which, and that the rest is done', async () => {
      const trigger = { key: 'event.updated', parameters: {} };
      const actions = steps('notify.self', 'calendar.updateEvent');
      await open(own({ status: 'ACTIVE', trigger, actions, ...asSent('calendar.updateEvent', 'PARTIAL') }), MEMBER);
      await waitFor(() => expect(client.isFetching()).toBe(0));

      expect(
        screen.getByText('This will run whenever its trigger happens, but Diaspora leaves out “Update it in my calendar”.')
      ).toBeTruthy();
      expect(screen.getByText('Partly works')).toBeTruthy();
      expect(screen.getByLabelText(/^Ready\. Tell me\./)).toBeTruthy();
      expect(
        screen.getByLabelText(/^Left out\. Update it in my calendar\. Diaspora cannot write to your calendar by itself/)
      ).toBeTruthy();
      for (const words of PROMISES) expect(screen.queryByText(words)).toBeNull();
    });

    it('does not offer to turn on one that has nothing else, and says why', async () => {
      const trigger = { key: 'event.rsvpConfirmed', parameters: {} };
      const actions = steps('calendar.addEvent');
      const templateId = 'event-to-calendar';
      const sent = asSent('calendar.addEvent', 'BACKEND_GAP');
      await open(own({ status: 'PAUSED', trigger, actions, templateId, ...sent }), MEMBER);
      await waitFor(() => expect(client.isFetching()).toBe(0));

      expect(screen.getByText('Diaspora cannot do what this is for, so it would do nothing. You can delete it.')).toBeTruthy();
      expect(screen.getByText('Does nothing')).toBeTruthy();
      for (const words of PROMISES) expect(screen.queryByText(words)).toBeNull();

      expect(button(TURN_ON)).toBeNull();
      expect(screen.getByText('Turning this on would do nothing. You can set up a new one.')).toBeTruthy();
      fireEvent.press(screen.getByRole('button', { name: 'Set up a new one' }));
      expect(mockPush).toHaveBeenCalledWith(`/automation/create?scope=user&template=${templateId}`);
    });
  });

  it.each([
    ['can still be run by hand', ['notify.self', 'item.save'], 1],
    ['cannot, when it has nothing else', ['item.save'], 0],
  ])('%s', async (_, keys, buttons) => {
    const trigger = { key: 'manual.run', parameters: {} };
    await open(own({ status: 'ACTIVE', trigger, actions: steps(...keys) }), MEMBER);

    expect(button('Pause this automation')).toBeTruthy();
    expect(screen.queryAllByRole('button', { name: 'Run it now' })).toHaveLength(buttons);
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

    const isRefused = async (name: string) => {
      fireEvent.press(screen.getByRole('button', { name }));

      expect(await screen.findByText('You do not have permission to do this.')).toBeTruthy();
      expect(screen.queryByText(/device settings/)).toBeNull();
    };

    // "Test" said nothing at all, and "Turn on" sent them to their phone's settings.
    await isRefused(TEST);
    fireEvent.press(screen.getByTestId('overlay-close'));
    await isRefused(TURN_ON);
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

const withReminders = () =>
  saved('user', {
    status: 'ACTIVE',
    attentionReason: null,
    actions: [{ id: 'a1', key: 'reminder.schedule', parameters: { offsetMinutes: '180' } }],
  });

it('says that the reminders it has set go with it, before it is deleted', async () => {
  await open(withReminders(), MEMBER);

  fireEvent.press(screen.getByRole('button', { name: 'Delete this automation' }));

  expect(screen.getByText('Delete this automation?')).toBeTruthy();
  expect(screen.getByText(/Any reminders it has set will be cancelled\./)).toBeTruthy();
  expect(mock.history.delete).toHaveLength(0);
});

describe('pausing a running one', () => {
  const PAUSE = 'Pause this automation';
  const ASKED = 'Pause this automation?';
  const WITHOUT_THE_ROLE = answered({ canReachMembers: false });
  const running = () => saved('community', { status: 'ACTIVE', attentionReason: null });
  /** The button under the page says "Pause" too, so its answers are looked for in the question. */
  const answerWith = (label: string) =>
    fireEvent.press(within(screen.getByTestId('alert-dialog')).getByRole('button', { name: label }));
  /** The states the platform has been asked for. */
  const askedFor = () => mock.history.patch.map(({ data }) => JSON.parse(data).status);

  beforeEach(() => {
    const paused = { ...running(), status: 'PAUSED' };
    mock.onPatch(`${DETAIL_URL}/status`).reply(() => {
      mock.onGet(DETAIL_URL).reply(200, { data: paused });
      return [200, { data: { automation: paused, cancelledRuns: 0 } }];
    });
  });

  async function pressPause(automation: AutomationDefinition, access: AutomationAccess | null) {
    await open(automation, access);
    await waitFor(() => expect(client.isFetching()).toBe(0));
    fireEvent.press(screen.getByRole('button', { name: PAUSE }));
  }

  it('asks somebody who could not turn it on again, and does it once they have said so', async () => {
    await pressPause(running(), WITHOUT_THE_ROLE);

    expect(screen.getByText(ASKED)).toBeTruthy();
    expect(screen.getByText(/Somebody with the right role will have to\.$/)).toBeTruthy();
    expect(askedFor()).toEqual([]);

    answerWith('Pause');

    // And the page then says what the question did.
    expect(await screen.findByText(NOT_YOUR_ROLE)).toBeTruthy();
    expect(askedFor()).toEqual(['PAUSED']);
    expect(button(TURN_ON)).toBeNull();
  });

  it.each([
    ['its button', () => answerWith('Keep it')],
    ['a tap beside the question', () => fireEvent.press(screen.getByTestId('overlay-backdrop', { includeHiddenElements: true }))],
    ['Back', () => fireEvent(screen.getByTestId('alert-dialog'), 'requestClose')],
  ])('changes nothing when they say no, with %s', async (_, sayNo) => {
    await pressPause(running(), WITHOUT_THE_ROLE);
    expect(screen.getByText(ASKED)).toBeTruthy();

    sayNo();

    // An answer is acted on a tenth of a second after it is given.
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 200)));
    expect(askedFor()).toEqual([]);
    expect(screen.queryByText(ASKED)).toBeNull();
    expect(button(PAUSE)).toBeTruthy();
  });

  it('tells a creator about their own, and points to nobody', async () => {
    const actions = [{ id: 'a1', key: 'notify.followers', parameters: {} }];
    const own = saved('creator', { status: 'ACTIVE', attentionReason: null, actions });
    await pressPause(own, answered({ canCreatePersonal: true, canCreateForCreator: true }));

    expect(screen.getByText(ASKED)).toBeTruthy();
    expect(screen.getByText(/you do not have permission to turn it on again at the moment\.$/)).toBeTruthy();
    expect(screen.queryByText(/right role/)).toBeNull();
  });

  it('says that the reminders it has set go with it, to somebody who can turn it on again too', async () => {
    await pressPause(withReminders(), MEMBER);

    expect(screen.getByText(/^Any reminders it has set will be cancelled/)).toBeTruthy();
    // Nothing on this page can change that time, so it is said here.
    expect(screen.getByText('Remind me 3 hours before it starts')).toBeTruthy();
    expect(askedFor()).toEqual([]);

    answerWith('Pause');

    await waitFor(() => expect(askedFor()).toEqual(['PAUSED']));
  });

  it.each([
    ['somebody who can turn it on again', COMMUNITY_ADMIN],
    ['anybody the platform would not say about', null],
  ])('is one tap for %s', async (_, access) => {
    await pressPause(running(), access);

    await waitFor(() => expect(askedFor()).toEqual(['PAUSED']));
    expect(screen.queryByText(ASKED)).toBeNull();
  });

  it('is one tap while the platform has yet to say', async () => {
    let say: () => void = () => undefined;
    const answer = new Promise<void>((resolve) => (say = resolve));
    mock.onGet(DETAIL_URL).reply(200, { data: running() });
    mock.onGet(CAPABILITIES_URL).reply(() => answer.then(() => [200, { data: WITHOUT_THE_ROLE }]));
    renderScreen(<AutomationDetailScreen />);

    fireEvent.press(await screen.findByRole('button', { name: PAUSE }));

    await waitFor(() => expect(askedFor()).toEqual(['PAUSED']));
    expect(screen.queryByText(ASKED)).toBeNull();

    // It says no after all, and only now is there nothing to turn it on with.
    expect(await screen.findByRole('button', { name: TURN_ON })).toBeTruthy();
    say();
    expect(await screen.findByText(NOT_YOUR_ROLE)).toBeTruthy();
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
    build({ scope: 'community' }, COMMUNITY_ADMIN);

    // Nothing chosen yet, so there is nothing to turn on.
    expect(await screen.findByTestId('automation-trigger-picker')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save as a draft' })).toBeTruthy();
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

  describe('on who a community’s reaches', () => {
    const welcome = { template: 'welcome-new-members', scope: 'community', group: OTHER_COMMUNITY };
    const CANNOT_RUN = 'Waiting on Diaspora';

    /** What the server says of “Tell the community”. */
    const canTellThem = (isAvailable: boolean) => {
      const tell = { key: 'notify.community', domain: 'community', isAvailable, allowedOwners: null };
      mock.onGet('/automations/catalog').reply(200, { data: { triggers: [], conditions: [], actions: [tell] } });
    };

    it('says that it is not known yet, and no more, before the server has answered and when it could not', async () => {
      let fail: () => void = () => undefined;
      const answer = new Promise<void>((resolve) => (fail = resolve));
      mock.onPost(AUDIENCE_URL).reply(() => answer.then(() => [503]));
      canTellThem(true);
      build(welcome, COMMUNITY_ADMIN);
      expect(screen.getByText('Not known yet')).toBeTruthy();

      for (const answers of ['before', 'after']) {
        if (answers === 'after') {
          fail();
          await waitFor(() => expect(client.isFetching()).toBe(0));
        }

        expect(await screen.findByText(WILL_RUN)).toBeTruthy();
        expect(screen.getByText('Not known yet')).toBeTruthy();
        for (const words of ['Only you', CANNOT_RUN]) expect(screen.queryByText(words)).toBeNull();
        expect(screen.queryByLabelText(/^Coming later/)).toBeNull();
      }
      expect(mock.history.post.map(({ url }) => url)).toContain(AUDIENCE_URL);
    });

    it('still says that Diaspora cannot run it, where the server says that it cannot tell them', async () => {
      mock.onPost(AUDIENCE_URL).reply(503);
      canTellThem(false);
      build(welcome, COMMUNITY_ADMIN);
      await waitFor(() => expect(client.isFetching()).toBe(0));

      expect(screen.getByText(CANNOT_RUN)).toBeTruthy();
      expect(screen.getByLabelText(/^Coming later\. Tell the community/)).toBeTruthy();
      expect(screen.queryByText(WILL_RUN)).toBeNull();
    });

    it('says that a small one is small, in the server’s words', async () => {
      mock.onPost(AUDIENCE_URL).reply(200, { data: SMALL });
      build(welcome, COMMUNITY_ADMIN);

      expect(await screen.findByText(SMALL.description)).toBeTruthy();
      expect(screen.getByLabelText(`This reaches ${SMALL.description}`)).toBeTruthy();
      expect(screen.queryByText(/not known/i)).toBeNull();
    });
  });
});
