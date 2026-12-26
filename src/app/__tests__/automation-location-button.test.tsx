/**
 * “Location while the app is open”: what the app says of it, and what a press on “Use my
 * location while the app is open” does — 25 and 26 Dec 2026.
 *
 * An arrival is noticed while two things hold: the setting is on, and the phone gives its
 * location. The automation's page, the builder and the automation settings read the setting
 * alone. They said “On” to a member whose phone had taken the permission back, and nothing
 * was noticed.
 *
 * The button dropped the answer. The phone said no, the server refused or there was no
 * connection, and nothing changed on the page. It stood in the builder too, and switched
 * location on there for an automation that was perhaps never saved.
 *
 * The real screens and hooks, on the real API client, with the reporter that the app mounts at
 * its root. The phone is stood in for: what it allows, its question, and its settings.
 */
import React from 'react';
import { ActivityIndicator, AppState, Linking, Platform, type AppStateStatus } from 'react-native';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { PresenceReporter } from '@/hooks/presence';
import { bindQueryOnlineManager, useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import { noAutomationAccess } from '@/types/automation';
import AutomationBuilderScreen from '../automation/create';
import AutomationDetailScreen from '../automation/[id]';
import AutomationSettingsScreen from '../automation/settings';
import { staysInSight } from './support/in-sight';

let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useLocalSearchParams: () => mockParams,
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));

interface Answer {
  status: 'granted' | 'denied' | 'undetermined';
  granted: boolean;
  android?: { accuracy: 'fine' | 'coarse' | 'none' };
  ios?: { accuracy: 'full' | 'reduced' };
}

/** What the phone allows the app, and its own switch for location. */
const mockPhone = { isOn: true, allows: null as unknown as Answer };
/** The phone's answer about the app. A test can make it wait, or fail. */
const mockRead = jest.fn(async () => mockPhone.allows);
const mockQuestion = jest.fn();
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  hasServicesEnabledAsync: async () => mockPhone.isOn,
  getForegroundPermissionsAsync: () => mockRead(),
  requestForegroundPermissionsAsync: () => mockQuestion(),
  getCurrentPositionAsync: async () => ({ coords: { latitude: -20.24, longitude: 57.47, accuracy: 20 } }),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 320, height: 568 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads the whole screen through real hooks; it can take
// longer than the default five seconds on a cold run.
jest.setTimeout(30000);

const MEMBER_ID = '01a05770-33f2-7600-8000-0000000000f1';
const SETTING = '/location/me/presence';
const SWITCHED_ON = [`put ${SETTING}`];
const REPORTED = `post ${SETTING}/ping`;

const YES: Answer = { status: 'granted', granted: true, android: { accuracy: 'fine' } };
const NO: Answer = { status: 'denied', granted: false, android: { accuracy: 'none' } };
const NOT_ASKED: Answer = { ...NO, status: 'undetermined' };
const ROUGH: Answer = { ...YES, android: { accuracy: 'coarse' } };
const ROUGH_ON_AN_IPHONE: Answer = { status: 'granted', granted: true, ios: { accuracy: 'reduced' } };

const IS_ON = 'On. Arrivals are noticed while Diaspora is open on your phone.';
const COULD_NOT_CHECK = /Diaspora could not check that just now\.$/;
const NOT_ALLOWED = 'Your phone does not allow Diaspora to use your location, so arrivals are not noticed.';
const ONLY_ROUGH = /^Your phone gives Diaspora only an approximate location/;
const SWITCHED_OFF = 'Location is switched off on your phone, so arrivals are not noticed until you switch it on.';
/** Anything the line can say. */
const THE_LINE = /[Aa]rrivals are (not )?noticed|to notice when you arrive/;

const USE_IT = 'Use my location while the app is open';
const USE_THE_PRECISE_ONE = 'Use my precise location';
const OPEN_THE_PHONE = 'Open your phone’s settings';

const arrival = {
  id: 'a1',
  name: 'When I reach Rose Hill',
  description: '',
  status: 'ACTIVE',
  scope: {
    ownerKind: 'user',
    ownerId: MEMBER_ID,
    ownerLabel: 'You',
    communityIds: [],
    isCrossCommunity: false,
    countryCodes: [],
    neighbourhoodIds: [],
  },
  source: 'builder',
  templateId: null,
  trigger: { key: 'location.enteredArea', parameters: {} },
  conditions: [],
  actions: [{ id: 'x1', key: 'notify.self', parameters: {} }],
  schedule: null,
  support: 'CONNECTED',
  gapIds: [],
  createdAt: '2026-12-01T09:00:00Z',
  updatedAt: '2026-12-20T09:00:00Z',
  lastRunAt: null,
  nextRunAt: null,
  executionCount: 0,
  lastRunStatus: null,
  attentionReason: null,
  audit: [],
  isSimulated: false,
};

let mock: MockAdapter;
let client: QueryClient;
let unbind: () => void;
let openSettings: jest.SpyInstance;
let sendIntent: jest.SpyInstance;
/** Whoever wants to know when the app goes away, comes back or is uncovered. */
let watchers: { event: string; listener: (...state: [] | [AppStateStatus]) => void }[];

/** What the member says once the phone asks. */
const whenAsked = (answer: Answer) => mockQuestion.mockImplementation(async () => (mockPhone.allows = answer));

beforeEach(() => {
  Object.assign(mockPhone, { isOn: true, allows: YES });
  mockRead.mockReset().mockImplementation(async () => mockPhone.allows);
  mockQuestion.mockReset();
  whenAsked(YES);
  openSettings = jest.spyOn(Linking, 'openSettings').mockReset().mockResolvedValue(undefined);
  sendIntent = jest.spyOn(Linking, 'sendIntent').mockReset().mockResolvedValue(undefined);
  watchers = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((event, listener) => {
    const watcher = { event, listener };
    watchers.push(watcher);
    return { remove: () => void (watchers = watchers.filter((one) => one !== watcher)) };
  });
  mock = new MockAdapter(apiClient);
  mock.onGet('/automations/a1').reply(200, { data: arrival });
  mock.onGet('/automations/a1/audit').reply(200, { data: [] });
  mock.onGet('/automations/runs').reply(200, { data: { items: [], nextCursor: null, totalCount: 0 } });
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
  mock.onGet('/notifications/preferences').reply(200, { data: {} });
  settingIs(false);
  mock.onPut(SETTING).reply(200, { data: { enabled: true } });
  mock.onPost(`${SETTING}/ping`).reply(200, { data: { evaluated: true, outcome: 'unchanged', announced: false } });
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 }, mutations: { gcTime: 0 } },
  });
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
  client.clear();
  jest.restoreAllMocks();
});

const settingIs = (enabled: boolean) => mock.onGet(SETTING).reply(200, { data: { enabled } });
const button = () => screen.getByRole('button', { name: USE_IT });
/** Every button that is about location, whatever it is called. */
const buttons = () =>
  [USE_IT, USE_THE_PRECISE_ONE, OPEN_THE_PHONE].filter((name) => screen.queryByRole('button', { name }));

const tell = (event: string, ...state: [] | [AppStateStatus]) =>
  act(async () => watchers.filter((one) => one.event === event).forEach(({ listener }) => listener(...state)));
const comeBack = () => tell('change', 'active');

function show(page: React.ReactElement, params: Record<string, string>) {
  mockParams = params;
  render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <PresenceReporter />
            {page}
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}
const everythingIsRead = () => waitFor(() => expect(client.isFetching()).toBe(0));

const openPage = async () => {
  show(<AutomationDetailScreen />, { id: 'a1' });
  await everythingIsRead();
};
const openSettingsPage = async () => {
  show(<AutomationSettingsScreen />, {});
  await everythingIsRead();
};
const openBuilder = async () => {
  show(<AutomationBuilderScreen />, {});
  await everythingIsRead();
  fireEvent.press(await screen.findByTestId('automation-trigger-option-location.enteredArea'));
};

const sent = () =>
  mock.history
    .filter(({ method, url }) => method !== 'get' && url !== '/automations/audience')
    .map(({ method, url }) => `${method} ${url}`);

/** What the page says over itself, wherever it has been scrolled to. */
async function answered(title: string) {
  expect(staysInSight(await screen.findByText(title))).toBe(true);
  return within(screen.getByTestId('alert-dialog'));
}

/** The phone with the setting on, the line for it, the automation settings' few words, and the button that helps. */
const PHONES: [string, Partial<typeof mockPhone>, RegExp | string, string, string[]][] = [
  ['gives its location', {}, IS_ON, 'On', []],
  ['has taken the permission back', { allows: NO }, NOT_ALLOWED, 'Not allowed by your phone', [USE_IT]],
  ['was never asked', { allows: NOT_ASKED }, NOT_ALLOWED, 'Not allowed by your phone', [USE_IT]],
  ['gives only an approximate location', { allows: ROUGH }, ONLY_ROUGH, 'Only approximate, which is usually too rough', [USE_THE_PRECISE_ONE]],
  ['is an iPhone that gives only an approximate one', { allows: ROUGH_ON_AN_IPHONE }, ONLY_ROUGH, 'Only approximate, which is usually too rough', [USE_THE_PRECISE_ONE]],
  ['has location switched off', { isOn: false }, SWITCHED_OFF, 'Switched off on your phone', [OPEN_THE_PHONE]],
  // An iPhone answers no for every app while its own switch is off.
  ['has location switched off, and says no for the app as well', { isOn: false, allows: NO }, SWITCHED_OFF, 'Switched off on your phone', [OPEN_THE_PHONE]],
];

describe('while the setting is on', () => {
  beforeEach(() => settingIs(true));

  it.each(PHONES)('says what holds when the phone %s', async (_what, phone, line, _short, helps) => {
    Object.assign(mockPhone, phone);
    await openPage();

    expect(await screen.findByText(line)).toBeTruthy();
    expect(screen.getAllByText(THE_LINE)).toHaveLength(1);
    expect(buttons()).toEqual(helps);
    // Reading is not asking.
    expect(mockQuestion).not.toHaveBeenCalled();
  });

  it.each(PHONES)('says the same in the automation settings when the phone %s', async (_what, phone, _line, short) => {
    Object.assign(mockPhone, phone);
    await openSettingsPage();

    expect(await screen.findByText(`Location while the app is open: ${short}`)).toBeTruthy();
  });

  it('says nothing of it until the phone has answered, and then that it could not check when it could not', async () => {
    let fail: (cause: Error) => void = () => undefined;
    mockRead.mockReturnValue(new Promise((_, reject) => (fail = reject)));
    show(<AutomationDetailScreen />, { id: 'a1' });

    expect(await screen.findByText('What this needs')).toBeTruthy();
    await waitFor(() => expect(mockRead).toHaveBeenCalled());
    expect(screen.queryByText(THE_LINE)).toBeNull();

    await act(async () => fail(new Error('no answer')));
    expect(await screen.findByText(COULD_NOT_CHECK)).toBeTruthy();
    expect(buttons()).toEqual([USE_IT]);
  });

  it('reads the phone again when the app comes back, and the app reports again', async () => {
    mockPhone.allows = NO;
    await openPage();
    expect(await screen.findByText(NOT_ALLOWED)).toBeTruthy();

    mockPhone.allows = YES;
    await comeBack();

    expect(await screen.findByText(IS_ON)).toBeTruthy();
    expect(buttons()).toEqual([]);
    await waitFor(() => expect(sent()).toEqual([REPORTED]));
  });

  it('stops saying “On” when the permission was taken back meanwhile', async () => {
    await openPage();
    expect(await screen.findByText(IS_ON)).toBeTruthy();

    mockPhone.allows = NO;
    await tell('change', 'background');
    await comeBack();

    expect(await screen.findByText(NOT_ALLOWED)).toBeTruthy();
    expect(screen.queryByText(IS_ON)).toBeNull();
    expect(sent()).toEqual([]);
  });

  it('notices the switch in Android’s shade, which covers the app and does not leave it', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await openPage();
    expect(await screen.findByText(IS_ON)).toBeTruthy();

    mockPhone.isOn = false;
    await tell('focus');

    expect(await screen.findByText(SWITCHED_OFF)).toBeTruthy();
  });

  it('reports when it says “On” after the phone allowed it beside the app, as on a split screen', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    mockPhone.allows = NO;
    await openPage();
    await comeBack();
    expect(await screen.findByText(NOT_ALLOWED)).toBeTruthy();
    expect(sent()).toEqual([]);

    mockPhone.allows = YES;
    await tell('focus');

    expect(await screen.findByText(IS_ON)).toBeTruthy();
    await waitFor(() => expect(sent()).toEqual([REPORTED]));
  });

  it('asks an iPhone for no event that it does not have', async () => {
    await openPage();
    expect(new Set(watchers.map(({ event }) => event))).toEqual(new Set(['change']));
  });
});

describe('in the builder', () => {
  const ALREADY = 'Diaspora already uses your location while it is open, for your arrival automations.';
  const WHEN_SAVED = 'Saving this asks to use your location, and switches it on if you allow it.';

  it.each<[string, boolean, Partial<typeof mockPhone>, RegExp | string, isInUse: boolean]>([
    ['the setting is off', false, {}, WHEN_SAVED, false],
    ['an arrival is noticed already', true, {}, IS_ON, true],
    ['the phone does not allow it', true, { allows: NO }, WHEN_SAVED, false],
    ['the phone gives only an approximate one', true, { allows: ROUGH }, WHEN_SAVED, false],
    ['location is switched off on the phone', true, { isOn: false }, SWITCHED_OFF, false],
  ])('has nothing to press, and says what a save does, when %s', async (_when, isOn, phone, line, isInUse) => {
    settingIs(isOn);
    Object.assign(mockPhone, phone);
    await openBuilder();

    expect(await screen.findByText(line)).toBeTruthy();
    expect(buttons()).toEqual([]);
    expect(screen.queryByText(ALREADY) !== null).toBe(isInUse);
  });

  it('leaves the setting and the phone as they were for somebody who goes without saving', async () => {
    await openBuilder();
    screen.unmount();

    expect(sent()).toEqual([]);
    expect(mockQuestion).not.toHaveBeenCalled();
  });
});

describe('when the phone is still in the way after a press', () => {
  it.each<[string, Answer, string, RegExp, sent: string[]]>([
    ['says no', NO, 'Diaspora cannot use your location', /Allow location for Diaspora in your phone’s settings\. If the button is still there when you come back, press it again\.$/, []],
    ['gives only an approximate location', ROUGH, 'Diaspora has only your approximate location', /Allow the precise location for Diaspora in your phone’s settings\.$/, SWITCHED_ON],
  ])('leads to the app’s settings when it %s', async (_what, answer, title, hint, reached) => {
    whenAsked(answer);
    await openPage();
    fireEvent.press(button());

    const said = await answered(title);
    expect(said.getByText(hint)).toBeTruthy();
    expect(sent()).toEqual(reached);

    fireEvent.press(said.getByRole('button', { name: 'Open Settings' }));
    await waitFor(() => expect(openSettings).toHaveBeenCalledTimes(1));
  });

  it('leads to the phone’s own switch when location is off for the whole phone', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    mockPhone.isOn = false;
    await openPage();
    fireEvent.press(button());

    const said = await answered('Location is switched off on your phone');
    expect(sent()).toEqual(SWITCHED_ON);
    fireEvent.press(said.getByRole('button', { name: 'Open Settings' }));

    await waitFor(() => expect(sendIntent).toHaveBeenCalledWith('android.settings.LOCATION_SOURCE_SETTINGS'));
    expect(openSettings).not.toHaveBeenCalled();
  });
});

describe('“Open your phone’s settings”', () => {
  beforeEach(() => {
    settingIs(true);
    mockPhone.isOn = false;
  });

  it('opens the phone’s switch for location', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await openPage();
    fireEvent.press(await screen.findByRole('button', { name: OPEN_THE_PHONE }));

    expect(sendIntent).toHaveBeenCalledWith('android.settings.LOCATION_SOURCE_SETTINGS');
    expect(openSettings).not.toHaveBeenCalled();
  });

  it('opens the app’s own settings on a phone that has no page for the switch', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    sendIntent.mockRejectedValue(new Error('Could not launch Intent'));
    await openPage();
    fireEvent.press(await screen.findByRole('button', { name: OPEN_THE_PHONE }));

    await waitFor(() => expect(openSettings).toHaveBeenCalledTimes(1));
  });

  it('opens the app’s own settings on an iPhone, which opens nothing nearer', async () => {
    await openPage();
    fireEvent.press(await screen.findByRole('button', { name: OPEN_THE_PHONE }));

    expect(openSettings).toHaveBeenCalledTimes(1);
  });
});

it('goes from off to “On” with nothing in between', async () => {
  await openPage();
  // The phone is read before the setting goes on. Whoever reads it only then waits for ever.
  mock.onPut(SETTING).reply(() => {
    mockRead.mockReturnValue(new Promise(() => undefined));
    return [200, { data: { enabled: true } }];
  });
  fireEvent.press(button());

  expect(await screen.findByText(IS_ON)).toBeTruthy();
});

it('says that nothing was sent with no connection, and does not ask the phone', async () => {
  await openPage();
  act(() => useConnectivityStore.getState().recordNetworkFailure());
  fireEvent.press(button());

  const answer = await answered('Using your location needs a connection, and nothing was sent.');
  expect(answer.getByText('Try again when you are back online.')).toBeTruthy();
  expect(mockQuestion).not.toHaveBeenCalled();

  act(() => useConnectivityStore.getState().recordSuccess());
  expect(client.isMutating()).toBe(0);
  expect(sent()).toEqual([]);
});

it.each([
  ['it is refused', () => mock.onPut(SETTING).reply(403), 'You do not have permission to do this.', 'Open the Trust Centre to see how your account stands.'],
  ['the server fails', () => mock.onPut(SETTING).reply(500), 'Diaspora could not be reached.', 'Check your connection and try again.'],
  ['the answer is lost', () => mock.onPut(SETTING).networkError(), 'No connection.', 'Check your connection and try again.'],
])('says so when %s', async (_what, goWrong, title, hint) => {
  await openPage();
  goWrong();
  fireEvent.press(button());

  expect((await answered(title)).getByText(hint)).toBeTruthy();
  expect(screen.queryByText(IS_ON)).toBeNull();
});

it('stops saying that it could not check once it has', async () => {
  mock.onGet(SETTING).reply(503);
  await openPage();
  expect(screen.getByText(COULD_NOT_CHECK)).toBeTruthy();

  mock.onGet(SETTING).reply(200, { data: { enabled: true } });
  fireEvent.press(button());

  expect(await screen.findByText(IS_ON)).toBeTruthy();
  expect(screen.queryByText(COULD_NOT_CHECK)).toBeNull();
  // It was on already.
  expect(sent()).toEqual([]);
});

it('shows that it is working, and does not start twice', async () => {
  let answerThePhone: (answer: Answer) => void = () => undefined;
  mockQuestion.mockReturnValue(new Promise((resolve) => (answerThePhone = resolve)));
  await openPage();
  expect(within(button()).UNSAFE_queryByType(ActivityIndicator)).toBeNull();
  fireEvent.press(button());

  await waitFor(() => expect(button()).toBeBusy());
  expect(within(button()).UNSAFE_getByType(ActivityIndicator)).toBeTruthy();
  fireEvent.press(button());
  await act(async () => answerThePhone(YES));

  expect(await screen.findByText(IS_ON)).toBeTruthy();
  expect(mockQuestion).toHaveBeenCalledTimes(1);
  expect(sent()).toEqual(SWITCHED_ON);
});
