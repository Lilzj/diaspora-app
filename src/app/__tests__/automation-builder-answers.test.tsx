/**
 * The builder says what became of a save and of a test, and a save is one
 * automation however often it is pressed — 23 Dec 2026.
 *
 * "Save and turn on" was two requests: a draft, then the switch. When only the
 * second failed, the builder stayed open and nothing remembered the draft, so
 * every further press saved another. A member at the limit of automations that
 * can be on got one more draft with each press, and was never told of any.
 *
 * And a test the platform refused looked like a good one: the phone's own result
 * was shown in place of the refusal. Whatever the answer was, it was drawn at the end
 * of the form, a long way from the button (24 Dec 2026).
 *
 * How a save is settled is pinned in `lib/automation/__tests__/builder-save.test.ts`.
 * This is the real screen and hooks, on the real API client, with a stand-in for
 * the platform that keeps what it is sent.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { atTheLimit, standInPlatform, type StandInPlatform } from '@/lib/automation/__tests__/support/stand-in-platform';
import { automationKeys } from '@/lib/automation/query-keys';
import { bindQueryOnlineManager, useConnectivityStore } from '@/lib/platform/connectivity';
import { peekCreatorEvents, resetCreatorEvents } from '@/lib/platform/creator-analytics';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import { noAutomationAccess } from '@/types/automation';
import AutomationBuilderScreen from '../automation/create';
import { staysInSight } from './support/in-sight';

let mockParams: Record<string, string> = {};
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useLocalSearchParams: () => mockParams,
  router: { push: jest.fn(), replace: (...args: unknown[]) => mockReplace(...args) },
}));

const mockSwitchLocationOn = jest.fn(async () => 'on');
jest.mock('@/hooks/presence', () => ({
  ...jest.requireActual('@/hooks/presence'),
  useSwitchPresenceOn: () => mockSwitchLocationOn,
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads the whole screen through real hooks; it can take
// longer than the default five seconds on a cold run.
jest.setTimeout(30000);

const MEMBER_ID = '01a05770-33f2-7600-8000-0000000000f1';
const SAVE = 'Save and turn on';
const DRAFT = 'Save as a draft';
const TEST = 'Test this automation';

const MAY_BE_SAVED_AND_ON = 'This may already be saved and turned on.';
const SAVE_AGAIN = 'Diaspora did not confirm it. Save it again to be sure: you will not get a second one.';
const AT_THE_LIMIT = 'You have as many automations on as you can have at once.';
const NOT_ACCEPTED = 'Diaspora did not accept this.';

let mock: MockAdapter;
let client: QueryClient;
let platform: StandInPlatform;
let unbind: () => void;

beforeEach(() => {
  mockParams = { template: 'event-reminder' };
  mockReplace.mockClear();
  mockSwitchLocationOn.mockClear();
  resetCreatorEvents();
  mock = new MockAdapter(apiClient);
  platform = standInPlatform(mock);
  mock.onGet('/automations/capabilities').reply(200, {
    data: {
      ...noAutomationAccess(),
      provenance: 'server',
      canViewAutomations: true,
      canCreatePersonal: true,
      canUseLocationTriggers: true,
      grantedCapabilities: ['automations.location'],
    },
  });
  client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } });
  useConnectivityStore.setState({ isOnline: true, source: 'assumed', lastSuccessAt: null });
  // As the app does at its root: what the client learns is what React Query believes.
  unbind = bindQueryOnlineManager();
  // `status` as well: an unknown status starts the keystore restore on the first
  // request, which finds no session and signs the member out mid-test.
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: MEMBER_ID, accountState: 'DiasporaVerified' } as never,
  });
});

afterEach(() => {
  unbind();
  mock.restore();
  // The builder reads the community with a clean-up time of its own, thirty minutes, and Jest would wait for it.
  client.clear();
});

async function openBuilder(button = SAVE) {
  render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <AutomationBuilderScreen />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
  await screen.findByRole('button', { name: button });
}

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
/** Whatever it says. What it says is checked in tests of its own. */
const aFailureIsShown = () => screen.findByTestId('automation-error-notice');
const saves = () => platform.reached.filter((request) => request === 'POST /automations').length;

/** The app asks the platform every fifteen seconds while it believes it is offline. This is it answering. */
const backOnline = () => act(() => useConnectivityStore.getState().recordSuccess());
const goOffline = () => act(() => useConnectivityStore.getState().recordNetworkFailure());

const openedPageOf = async (id: string) =>
  waitFor(() => expect(mockReplace).toHaveBeenCalledWith(`/automation/${id}`));

const remindMe = (time: string): void => {
  fireEvent.press(screen.getByRole('radio', { name: time }));
};

/** The builder without a template, with a trigger and a step chosen by hand. */
async function buildFromNothing(trigger: string, action: string) {
  mockParams = {};
  await openBuilder(DRAFT);
  fireEvent.press(await screen.findByTestId(`automation-trigger-option-${trigger}`));
  fireEvent.press(await screen.findByTestId(`automation-action-option-${action}`));
  await screen.findByRole('button', { name: SAVE });
}

describe('“Save and turn on”', () => {
  it('saves one that is on from the start, and opens its page', async () => {
    await openBuilder();
    press(SAVE);

    await openedPageOf('made-1');
    expect(platform.saved).toMatchObject([{ status: 'ACTIVE' }]);
    // Nothing between saving it and turning it on, where the two could part.
    expect(platform.reached).toEqual(['POST /automations']);
    expect(mockReplace).toHaveBeenCalledTimes(1);
  });

  it('saves nothing at the limit, however often it is pressed, and says so', async () => {
    platform.refuses = atTheLimit;
    await openBuilder();

    for (const attempt of [1, 2, 3]) {
      press(SAVE);
      await waitFor(() => expect(saves()).toBe(attempt));
      expect(await screen.findByText(AT_THE_LIMIT)).toBeTruthy();
    }

    expect(platform.saved).toEqual([]);
    expect(screen.getByText(/^Nothing was saved\. Pause one to turn this on\./)).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('keeps it as a draft at the limit, when that is what they choose', async () => {
    platform.refuses = atTheLimit;
    await openBuilder();
    expect(screen.queryByRole('button', { name: DRAFT })).toBeNull();
    press(SAVE);
    fireEvent.press(await screen.findByRole('button', { name: DRAFT }));

    await openedPageOf('made-1');
    expect(platform.saved).toMatchObject([{ status: 'DRAFT' }]);
  });

  it.each([
    ['their role', [403, 'automation.scope_forbidden'], 'You do not have permission to do this.'],
    ['the automation itself', [400, 'automation.unknown_condition'], NOT_ACCEPTED],
  ] as const)('says nothing was saved when the platform refuses %s, and offers no draft', async (_what, refusal, words) => {
    platform.refuses = () => [...refusal];
    await openBuilder();
    press(SAVE);

    expect(await screen.findByText(words)).toBeTruthy();
    expect(screen.getByText(/^Nothing was saved\./)).toBeTruthy();
    // It would be refused as a draft too.
    expect(screen.queryByRole('button', { name: DRAFT })).toBeNull();
    expect(platform.saved).toEqual([]);
  });

  it.each(['unconfirmed', 'broken'] as const)('says it may be saved when the answer is %s, and saves no second one', async (fate) => {
    platform.fates = [fate];
    await openBuilder();
    press(SAVE);

    expect(await screen.findByText(MAY_BE_SAVED_AND_ON)).toBeTruthy();
    expect(screen.getByText(SAVE_AGAIN)).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();

    backOnline();
    press(SAVE);

    await openedPageOf('made-1');
    expect(platform.saved).toMatchObject([{ status: 'ACTIVE' }]);
  });

  it('saves it when the first try never arrived', async () => {
    platform.fates = ['unsent'];
    await openBuilder();
    press(SAVE);
    // The phone cannot tell this from a lost reply, and does not claim to.
    expect(await screen.findByText(MAY_BE_SAVED_AND_ON)).toBeTruthy();

    backOnline();
    press(SAVE);

    await openedPageOf('made-1');
    expect(platform.saved).toHaveLength(1);
  });

  const rename = (): void => {
    fireEvent.changeText(screen.getByLabelText('Name for this automation'), 'Before I fly');
  };

  it.each([
    ['its name', rename, { name: 'Before I fly' }],
    ['anything else', () => remindMe('3 hours before'), { actions: [{ parameters: '{"offsetMinutes":"180"}' }] }],
  ])('leaves one, with the change, when they change %s after an answer was lost', async (_what, change, changed) => {
    platform.fates = ['unconfirmed'];
    await openBuilder();
    press(SAVE);
    await aFailureIsShown();

    backOnline();
    change();
    press(SAVE);

    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(platform.saved).toMatchObject([{ status: 'ACTIVE', sent: changed }]);
    expect(mockReplace).toHaveBeenCalledWith(`/automation/${platform.saved[0].id}`);
  });

  it('takes two quick taps as one', async () => {
    await openBuilder();
    // Both before the button is drawn as busy.
    act(() => {
      press(SAVE);
      press(SAVE);
    });

    await openedPageOf('made-1');
    expect(platform.saved).toHaveLength(1);
    expect(saves()).toBe(1);
  });

  it('reads the member’s automations again when it cannot say whether this is one of them', async () => {
    platform.fates = ['unconfirmed'];
    await openBuilder();
    const readAgain = jest.spyOn(client, 'invalidateQueries');
    press(SAVE);

    await aFailureIsShown();
    expect(readAgain).toHaveBeenCalledWith({ queryKey: automationKeys.all(MEMBER_ID) });
  });

  it('counts it once as created and once as turned on, after a lost answer too', async () => {
    platform.fates = ['unconfirmed'];
    await openBuilder();
    press(SAVE);
    await aFailureIsShown();
    const counted = () =>
      peekCreatorEvents()
        .map(({ event }) => event)
        .filter((event) => event === 'automation.created' || event === 'automation.activated');
    expect(counted()).toEqual([]);

    backOnline();
    press(SAVE);

    await openedPageOf('made-1');
    expect(counted()).toEqual(['automation.created', 'automation.activated']);
  });
});

describe('saving with no connection', () => {
  it('says nothing was sent, and does not send it later', async () => {
    await openBuilder();
    goOffline();
    // Nothing can be turned on without a connection, and the button says so.
    press(DRAFT);

    expect(await screen.findByText('Saving this needs a connection, and nothing was sent.')).toBeTruthy();
    backOnline();
    await act(async () => undefined);

    expect(platform.reached).toEqual([]);
    expect(screen.getByRole('button', { name: SAVE })).toBeTruthy();
  });

  it('does not say so of a save that may have arrived', async () => {
    platform.fates = ['unconfirmed'];
    await openBuilder();
    press(SAVE);
    expect(await screen.findByText(SAVE_AGAIN)).toBeTruthy();

    // The app now believes it is offline, and asks for a draft in its place.
    press(DRAFT);

    expect(await screen.findByText(/^Save it again when you are back online/)).toBeTruthy();
    expect(screen.getByText(MAY_BE_SAVED_AND_ON)).toBeTruthy();
    expect(screen.queryByText(/nothing was sent/)).toBeNull();
    expect(platform.saved).toMatchObject([{ status: 'ACTIVE' }]);
  });

  it('does not say they are offline once they are not', async () => {
    platform.fates = ['unconfirmed'];
    await openBuilder();
    press(SAVE);
    await screen.findByText(SAVE_AGAIN);
    press(DRAFT);
    await screen.findByText(/when you are back online/);
    expect(screen.queryAllByText(/You are offline/)).not.toEqual([]);

    backOnline();

    await screen.findByRole('button', { name: SAVE });
    expect(screen.getByText(MAY_BE_SAVED_AND_ON)).toBeTruthy();
    expect(screen.queryByText(/You are offline/)).toBeNull();
  });
});

describe('an automation that watches for an arrival', () => {
  const buildOne = () => buildFromNothing('location.enteredArea', 'notify.self');

  it('asks for the member’s location once it is saved', async () => {
    await buildOne();
    mockSwitchLocationOn.mockImplementationOnce(async () => {
      expect(platform.saved).toHaveLength(1);
      expect(mockReplace).not.toHaveBeenCalled();
      return 'on';
    });
    press(SAVE);

    await openedPageOf('made-1');
    expect(mockSwitchLocationOn).toHaveBeenCalledTimes(1);
  });

  it('leaves their location alone when nothing was saved', async () => {
    platform.refuses = atTheLimit;
    await buildOne();
    press(SAVE);

    expect(await screen.findByText(AT_THE_LIMIT)).toBeTruthy();
    expect(mockSwitchLocationOn).not.toHaveBeenCalled();
  });
});

describe('how long before a reminder comes', () => {
  const ASKED = 'How long before do you want the reminder?';
  const REMINDER = 'automation-action-option-reminder.schedule';
  const threeHours = [{ key: 'reminder.schedule', parameters: '{"offsetMinutes":"180"}' }];

  it('is asked once by the template, and goes with the reminder', async () => {
    await openBuilder();
    expect(screen.getAllByText(/How long before/)).toHaveLength(1);
    remindMe('3 hours before');
    press(SAVE);

    await openedPageOf('made-1');
    expect(platform.saved[0].sent).toMatchObject({
      trigger: { key: 'event.rsvpConfirmed', parameters: '{}' },
      actions: threeHours,
      schedule: null,
    });
  });

  it('is asked once when they take the template’s reminder out and tick it again', async () => {
    await openBuilder();
    fireEvent.press(screen.getByTestId(REMINDER));
    expect(screen.queryByText(ASKED)).toBeNull();

    fireEvent.press(screen.getByTestId(REMINDER));
    remindMe('3 hours before');
    press(SAVE);

    await openedPageOf('made-1');
    expect(platform.saved[0].sent.actions).toMatchObject(threeHours);
  });

  it('is asked in an automation they build themselves', async () => {
    await buildFromNothing('event.created', 'reminder.schedule');
    expect(screen.getByText(ASKED)).toBeTruthy();
    remindMe('3 hours before');
    press(SAVE);

    await openedPageOf('made-1');
    expect(platform.saved[0].sent.actions).toMatchObject(threeHours);
  });

  it.each(['event.startingSoon', 'job.closingSoon'])('is not asked for %s alone, which the platform has a time for', async (trigger) => {
    await buildFromNothing(trigger, 'notify.self');
    expect(screen.queryByText(/How long before|Every day/)).toBeNull();
    press(SAVE);

    await openedPageOf('made-1');
    // With one, the platform would run it every day as well, about nothing.
    expect(platform.saved[0].sent.schedule).toBeNull();
  });
});

describe('“Test”', () => {
  const PHONES_RESULT = 'automation-simulation-result';
  const ACCEPTED = { data: { run: { conditionOutcomes: [] } } };
  const closeTheSheet = () => fireEvent.press(screen.getByTestId('overlay-close'));

  it.each([
    ['a good result', 200, ACCEPTED, 'Test run — nothing actually happened'],
    ['a refusal', 400, { code: 'automation.unknown_condition' }, NOT_ACCEPTED],
  ])('shows %s over the form, wherever that has been scrolled to', async (_what, status, answer, words) => {
    mock.onPost('/automations/simulate').reply(status, answer);
    await openBuilder();
    press(TEST);

    const sheet = within(await screen.findByTestId('automation-test-result'));
    expect(staysInSight(sheet.getByText(words))).toBe(true);
    closeTheSheet();

    expect(screen.queryByText(words)).toBeNull();
    expect(screen.getByRole('button', { name: SAVE })).toBeTruthy();
  });

  // This build's own table calls a reminder "not built yet", and the platform has set them all along.
  it.each([
    ['happens, when the platform can set one', true, 'Nothing was actually done. In a real run this would happen.'],
    ['does not happen, when it cannot', false, 'Diaspora cannot do this automatically yet, so nothing would happen.'],
  ])('says of the reminder that it %s', async (_what, isAvailable, words) => {
    const reminder = { key: 'reminder.schedule', domain: 'events', isAvailable, allowedOwners: null };
    mock.onGet('/automations/catalog').reply(200, { data: { triggers: [], conditions: [], actions: [reminder] } });
    mock.onPost('/automations/simulate').reply(200, ACCEPTED);
    await openBuilder();
    await waitFor(() => expect(client.getQueryData(automationKeys.catalog())).toBeTruthy());
    press(TEST);

    const sheet = within(await screen.findByTestId('automation-test-result'));
    expect(sheet.getByText(words)).toBeTruthy();
  });

  it('asks about the event they chose, and then about the next one they choose', async () => {
    const events = [
      { eventId: 'e1', title: 'Diwali dinner' },
      { eventId: 'e2', title: 'Holi picnic' },
    ];
    mock.onGet('/community-life/events').reply(200, { data: { items: events, nextCursor: null, hasMore: false } });
    mock.onPost('/automations/simulate').reply(200, ACCEPTED);
    await openBuilder();

    for (const { title } of events) {
      fireEvent.press(await screen.findByRole('button', { name: `Test against ${title}` }));
      press(TEST);
      await screen.findByTestId('automation-test-result');
      closeTheSheet();
    }

    const asked = mock.history.post.filter(({ url }) => url === '/automations/simulate');
    expect(asked.map(({ data }) => JSON.parse(data).sampleSubjectId)).toEqual(['e1', 'e2']);
  });

  it.each([
    ['its rules do not allow it', 'automation.unknown_condition'],
    // As on 11 Sep 2026, when it could read none of them.
    ['it cannot read it', 'Platform.Validation.Failed'],
  ])('says so when the platform refuses the automation, as %s', async (_why, code) => {
    mock.onPost('/automations/simulate').reply(400, { code });
    await openBuilder();
    press(TEST);

    expect(await screen.findByText(NOT_ACCEPTED)).toBeTruthy();
    expect(screen.queryByTestId(PHONES_RESULT)).toBeNull();
  });

  it('is answered by the phone when the connection is lost', async () => {
    mock.onPost('/automations/simulate').networkError();
    await openBuilder();
    press(TEST);

    expect(await screen.findByTestId(PHONES_RESULT)).toBeTruthy();
    expect(screen.queryByText(NOT_ACCEPTED)).toBeNull();
  });

  it('is answered by the phone when there was no connection to begin with', async () => {
    mock.onPost('/automations/simulate').networkError();
    await openBuilder();
    goOffline();
    press(TEST);

    expect(await screen.findByTestId(PHONES_RESULT)).toBeTruthy();
  });
});
