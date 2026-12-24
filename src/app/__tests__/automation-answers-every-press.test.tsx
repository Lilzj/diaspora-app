/**
 * A press on the automation pages gets an answer, and in sight — 24 Dec 2026.
 *
 * With no connection, a press was held and sent once there was one, so the words for it
 * were never shown (`hooks/__tests__/automation-presses-offline.test.tsx`). Now that they
 * are, they have to be seen. An automation's page drew what went wrong near its top, and
 * "Delete" is at its end. The switch of a saved search's alerts drew nothing, whatever
 * went wrong. "Test" drew its answer on the page as well, a long way from the button.
 *
 * The real screens and hooks, on the real API client. The builder's own are in
 * `automation-builder-answers.test.tsx`.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { EventReminderButton, SaveSearchButton } from '@/components/automation';
import { ThemeProvider } from '@/design-system';
import { bindQueryOnlineManager, useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import { noAutomationAccess, type AutomationDefinition } from '@/types/automation';
import AutomationDetailScreen from '../automation/[id]';
import SavedSearchesScreen from '../automation/searches';
import { staysInSight } from './support/in-sight';

const mockBack = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useLocalSearchParams: () => ({ id: 'a1' }),
  router: { push: (...args: unknown[]) => mockPush(...args), back: () => mockBack(), canGoBack: () => true },
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 320, height: 568 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads the whole screen through real hooks; it can take
// longer than the default five seconds on a cold run.
jest.setTimeout(30000);

const MEMBER_ID = '01a05770-33f2-7600-8000-0000000000f1';
const AUTOMATION = '/automations/a1';
const SAVED_SEARCHES = '/automations/saved-searches';
const REMINDERS = '/automations/reminders';

const REFUSED = 'You do not have permission to do this.';
const unsent = (what: string) => `${what} needs a connection, and nothing was sent.`;

/** A member's own, which they run themselves. */
const automation = (over: Partial<AutomationDefinition> = {}) => ({
  id: 'a1',
  name: 'Before I fly',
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
  trigger: { key: 'manual.run', parameters: {} },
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
  ...over,
});

let mock: MockAdapter;
let client: QueryClient;
let unbind: () => void;

beforeEach(() => {
  mockBack.mockClear();
  mockPush.mockClear();
  mock = new MockAdapter(apiClient);
  mock.onGet('/automations/runs').reply(200, { data: { items: [], nextCursor: null, totalCount: 0 } });
  mock.onGet(`${AUTOMATION}/audit`).reply(200, { data: [] });
  mock.onGet(REMINDERS).reply(200, { data: [] });
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } },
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

async function show(node: React.ReactElement) {
  render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>{node}</NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
  await waitFor(() => expect(client.isFetching()).toBe(0));
}

const goOffline = () => act(() => useConnectivityStore.getState().recordNetworkFailure());
const backOnline = () => act(() => useConnectivityStore.getState().recordSuccess());

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const inTheQuestion = () => within(screen.getByTestId('alert-dialog'));
const closeTheSheet = () => fireEvent.press(screen.getByTestId('overlay-close'));

const sent = () =>
  mock.history
    .filter(({ method, url }) => method !== 'get' && url !== '/automations/audience')
    .map(({ method, url }) => `${method} ${url}`);

/** The words are there, wherever the page has been scrolled to. */
async function answered(words: string) {
  const shown = await screen.findByText(words);
  expect(staysInSight(shown)).toBe(true);
}

/** Nothing is left to be sent. A request reaches the stub a moment later than React Query lets it go. */
function sendsNothingLater() {
  backOnline();
  expect(client.isMutating()).toBe(0);
  expect(sent()).toEqual([]);
}

describe('an automation’s page', () => {
  const access = (over: object) =>
    mock.onGet('/automations/capabilities').reply(200, {
      data: { ...noAutomationAccess(), provenance: 'server', ...over },
    });

  async function open(one: ReturnType<typeof automation>) {
    mock.onGet(AUTOMATION).reply(200, { data: one });
    await show(<AutomationDetailScreen />);
  }

  const deleteIt = () => {
    press('Delete this automation');
    fireEvent.press(inTheQuestion().getByRole('button', { name: 'Delete' }));
  };

  const PRESSES: [what: string, on: ReturnType<typeof automation>, pressIt: () => void, called: string, request: string][] = [
    ['Pause', automation(), () => press('Pause this automation'), 'Changing an automation', `patch ${AUTOMATION}/status`],
    ['Turn on', automation({ status: 'PAUSED' }), () => press('Turn this automation on'), 'Changing an automation', `patch ${AUTOMATION}/status`],
    ['Run it now', automation(), () => press('Run it now'), 'Running an automation', `post ${AUTOMATION}/run`],
    ['Delete', automation(), deleteIt, 'Deleting an automation', `delete ${AUTOMATION}`],
  ];

  beforeEach(() => {
    access({ canViewAutomations: true, canCreatePersonal: true });
  });

  it.each(PRESSES)('says that nothing was sent when “%s” is pressed with no connection', async (_what, on, pressIt, called, request) => {
    await open(on);
    goOffline();
    pressIt();
    await answered(unsent(called));
    sendsNothingLater();

    mock.onAny().reply(200, { data: { automation: on, cancelledRuns: 0, id: 'r1' } });
    pressIt();

    await waitFor(() => expect(sent()).toEqual([request]));
    expect(screen.queryByText(unsent(called))).toBeNull();
  });

  it.each(PRESSES)('says so when “%s” is refused', async (_what, on, pressIt) => {
    await open(on);
    mock.onAny().reply(403);
    pressIt();

    await answered(REFUSED);
  });

  it('says so to somebody it has nothing for but “Delete”', async () => {
    access({ canViewAutomations: true });
    const theirs = automation({ status: 'DISABLED', attentionReason: 'Whoever turned this on no longer has permission to run it.' });
    await open(theirs);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Turn this automation on' })).not.toBeOnTheScreen());

    goOffline();
    deleteIt();

    await answered(unsent('Deleting an automation'));
  });

  describe('“Test”', () => {
    const PHONES_RESULT = 'Test run — nothing actually happened';
    const sheet = () => screen.findByTestId('automation-test-result');

    it('opens its answer over the page, and only the newest one', async () => {
      await open(automation());
      mock.onPost('/automations/simulate').reply(403);
      press('Test this automation');

      expect(staysInSight(within(await sheet()).getByText(REFUSED))).toBe(true);
      closeTheSheet();
      expect(screen.queryByText(REFUSED)).toBeNull();

      mock.onPost('/automations/simulate').reply(200, { data: { run: { conditionOutcomes: [] } } });
      press('Test this automation');

      expect(staysInSight(within(await sheet()).getByText(PHONES_RESULT))).toBe(true);
      expect(screen.queryByText(REFUSED)).toBeNull();
    });

    it('is answered by the phone with no connection', async () => {
      await open(automation());
      mock.onPost('/automations/simulate').networkError();
      goOffline();
      press('Test this automation');

      expect(within(await sheet()).getByText(PHONES_RESULT)).toBeTruthy();
    });
  });
});

describe('the switch of a saved search’s alerts', () => {
  const search = {
    id: 's1',
    subject: 'marketplace',
    name: 'Bicycles',
    criteria: { q: 'bicycle' },
    querySummary: 'Rose Hill',
    alertsEnabled: true,
    alertFrequency: 'instant',
    watchFor: ['newMatch'],
    createdAt: '2026-12-01T09:00:00Z',
    lastMatchedAt: null,
    newMatchCount: null,
    automationId: null,
    isSimulated: false,
  };
  const pressIt = () => fireEvent.press(screen.getByRole('switch', { name: 'Alerts for Bicycles' }));

  beforeEach(async () => {
    mock.onGet(SAVED_SEARCHES).reply(200, { data: [search] });
    await show(<SavedSearchesScreen />);
  });

  it('says that nothing was sent with no connection', async () => {
    goOffline();
    pressIt();
    await answered(unsent('Changing a saved search'));
    sendsNothingLater();

    const off = { ...search, alertsEnabled: false, alertFrequency: 'off' };
    mock.onGet(SAVED_SEARCHES).reply(200, { data: [off] });
    mock.onPatch(`${SAVED_SEARCHES}/s1`).reply(200, { data: off });
    pressIt();

    expect(await screen.findByText('Alerts off')).toBeTruthy();
    expect(sent()).toEqual([`patch ${SAVED_SEARCHES}/s1`]);
    expect(screen.queryByText(unsent('Changing a saved search'))).toBeNull();
  });

  it('says so when it is refused', async () => {
    mock.onPatch(`${SAVED_SEARCHES}/s1`).reply(403);
    pressIt();

    await answered(REFUSED);
  });

  it('says so when the answer is lost, and not that nothing was sent', async () => {
    mock.onPatch(`${SAVED_SEARCHES}/s1`).networkError();
    pressIt();

    await answered('No connection.');
    expect(screen.queryByText(/nothing was/i)).toBeNull();
  });
});

describe('the buttons on other pages', () => {
  it('“Save this search” says that nothing was sent with no connection', async () => {
    await show(<SaveSearchButton subject="jobs" criteria={{ q: 'cook' }} querySummary="Cook" suggestedName="Cook" />);
    goOffline();
    press('Save this search');

    expect(await screen.findByText(unsent('Saving a search'))).toBeTruthy();
    expect(screen.getByText('Try again when you are back online.')).toBeTruthy();
    sendsNothingLater();

    mock.onPost(SAVED_SEARCHES).reply(200, { data: {} });
    press('Save this search');

    expect(await screen.findByText(/^We will let you know about new matches/)).toBeTruthy();
    expect(sent()).toEqual([`post ${SAVED_SEARCHES}`]);
  });

  it('“Remind me” says over the page that nothing was sent with no connection', async () => {
    await show(
      <EventReminderButton
        eventId="e1"
        eventTitle="Diwali dinner"
        timeZoneId="Europe/London"
        eventStartsAt="2027-01-09T18:00:00.000Z"
      />
    );
    fireEvent.press(screen.getByText('Remind me'));
    goOffline();
    fireEvent.press(screen.getByRole('radio', { name: '1 day before' }));

    await screen.findByTestId('alert-dialog');
    expect(inTheQuestion().getByText(unsent('Setting a reminder'))).toBeTruthy();
    expect(inTheQuestion().getByText('Try again when you are back online.')).toBeTruthy();
    sendsNothingLater();

    mock.onPost(REMINDERS).reply(200, { data: { state: 'scheduled', offsetMinutes: 1440 } });
    fireEvent.press(screen.getByRole('radio', { name: '1 day before', includeHiddenElements: true }));

    expect(await screen.findByText('Reminder set — 1 day before')).toBeTruthy();
    expect(sent()).toEqual([`post ${REMINDERS}`]);
  });
});
