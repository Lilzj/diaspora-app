/**
 * “Use my location while the app is open” says what came of a press — 25 Dec 2026.
 *
 * It stands where an automation that watches for an arrival says what it needs: in the
 * builder, and on the automation's own page. Both dropped the answer. The phone said no,
 * the server refused or there was no connection, and nothing changed on the page. And when
 * the setting had been on all along and only could not be read, the page went on saying so.
 *
 * The real screens and hooks, on the real API client. The phone is stood in for: its
 * question, and its settings.
 */
import React from 'react';
import { ActivityIndicator, Linking } from 'react-native';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { bindQueryOnlineManager, useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import { noAutomationAccess } from '@/types/automation';
import AutomationBuilderScreen from '../automation/create';
import AutomationDetailScreen from '../automation/[id]';
import { staysInSight } from './support/in-sight';

let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useLocalSearchParams: () => mockParams,
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));

const mockQuestion = jest.fn();
jest.mock('expo-location', () => ({ requestForegroundPermissionsAsync: () => mockQuestion() }));

const openSettings = jest.spyOn(Linking, 'openSettings');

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

const YES = { status: 'granted', granted: true, canAskAgain: true };
const NO = { status: 'denied', granted: false, canAskAgain: true };

const COULD_NOT_CHECK = /Diaspora could not check that just now\.$/;
const IS_ON = 'On. Arrivals are noticed while Diaspora is open on your phone.';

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

beforeEach(() => {
  mockQuestion.mockReset().mockResolvedValue(YES);
  openSettings.mockReset().mockResolvedValue(undefined);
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
  mock.onGet(SETTING).reply(200, { data: { enabled: false } });
  mock.onPut(SETTING).reply(200, { data: { enabled: true } });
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
});

const button = () => screen.getByRole('button', { name: 'Use my location while the app is open' });

async function show(page: React.ReactElement, params: Record<string, string>) {
  mockParams = params;
  render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>{page}</NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
  await waitFor(() => expect(client.isFetching()).toBe(0));
}

const openPage = () => show(<AutomationDetailScreen />, { id: 'a1' });
const openBuilder = async () => {
  await show(<AutomationBuilderScreen />, {});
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

describe.each([
  ['the builder', openBuilder],
  ['an automation’s page', openPage],
])('in %s', (_where, open) => {
  it('leads to the phone’s settings when the phone says no', async () => {
    mockQuestion.mockResolvedValue(NO);
    await open();
    fireEvent.press(button());

    const answer = await answered('Diaspora cannot use your location');
    expect(answer.getByText(/Allow location for Diaspora in your phone’s settings, then press the button again\.$/)).toBeTruthy();
    expect(sent()).toEqual([]);

    fireEvent.press(answer.getByRole('button', { name: 'Open Settings' }));
    await waitFor(() => expect(openSettings).toHaveBeenCalledTimes(1));
  });

  it('says that nothing was sent with no connection, and does not ask the phone', async () => {
    await open();
    act(() => useConnectivityStore.getState().recordNetworkFailure());
    fireEvent.press(button());

    const answer = await answered('Using your location needs a connection, and nothing was sent.');
    expect(answer.getByText('Try again when you are back online.')).toBeTruthy();
    expect(mockQuestion).not.toHaveBeenCalled();

    act(() => useConnectivityStore.getState().recordSuccess());
    expect(client.isMutating()).toBe(0);
    expect(sent()).toEqual([]);
  });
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
  let answerThePhone: (answer: typeof YES) => void = () => undefined;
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
