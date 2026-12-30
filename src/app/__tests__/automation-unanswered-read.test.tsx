/**
 * The automation screens claim nothing about the catalogue before it answers —
 * 20 and 26 Dec 2026.
 *
 * Two claims were made on every visit, for as long as a read was in flight, and
 * for as long as one was held or had failed (`docs/audits/held-reads-audit.md`,
 * a local file):
 *
 * - the builder said "There are no triggers available for this kind of
 *   automation." Every trigger needs the member's capability set, and until it
 *   answers `noAutomationAccess()` stands in for it, which grants nothing;
 * - the Automation Center said "This deployment is not running automations at
 *   the moment." The support read is null until it answers, and it settles its
 *   four parts together and never fails, so a capability set that did not answer
 *   arrived as "no engine". Its counts said "0 active · 0 in total" the same way.
 *
 * And all of them said that Diaspora cannot do what it does, where only the list of
 * what it can do had not come: the builder and the gallery marked it "Coming", the
 * Automation Center said "This deployment is not running automations", and the
 * settings that everything automations depend on is "Coming".
 *
 * The real hooks run against the real API client.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { TriggerPicker } from '@/components/automation';
import { automationKeys, scopeTokenFor } from '@/lib/automation/query-keys';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import { ACTION_CATALOG } from '@/lib/automation/actions';
import { CONDITION_CATALOG } from '@/lib/automation/conditions';
import { TRIGGER_CATALOG } from '@/lib/automation/triggers';
import type { AutomationAccess, AutomationScope } from '@/types/automation';
import AutomationBuilderScreen from '../automation/create';
import AutomationCenterScreen from '../automation/index';
import AutomationSettingsScreen from '../automation/settings';
import AutomationTemplatesScreen from '../automation/templates';

let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useLocalSearchParams: () => mockParams,
}));
// As in a release. A simulated build says that it is one, and nothing else of what runs.
jest.mock('@/config/automation-gaps', () => ({
  ...jest.requireActual('@/config/automation-gaps'),
  areAutomationGapsEnabled: () => false,
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads the whole screen through real hooks; it can take
// longer than the default five seconds on a cold run.
jest.setTimeout(30000);

const MEMBER_ID = '01a05770-33f2-7600-8000-0000000000f1';
const CAPABILITIES_URL = '/automations/capabilities';
const CATALOG_URL = '/automations/catalog';
const LIST_URL = '/automations';
/** The four reads the support read settles together. */
const SUPPORT_URLS = ['/notifications/preferences', '/notifications/categories', CAPABILITIES_URL, CATALOG_URL];

/** A capability set the server answered, granting personal automations and nothing more. */
const ANSWERED: AutomationAccess = {
  canViewAutomations: true,
  canCreatePersonal: true,
  canCreateForCommunity: false,
  canCreateForOrganization: false,
  canCreateForCreator: false,
  canCreateForBusiness: false,
  canCreatePlatformWide: false,
  canNotifyOtherMembers: false,
  canUseFinancialTriggers: false,
  canUseLocationTriggers: false,
  canViewOthersRuns: false,
  canManageOthersAutomations: false,
  maxActiveAutomations: 10,
  provenance: 'server',
  grantedCapabilities: [],
  canReachMembers: false,
  reachRefusal: null,
};

/** A catalogue in which nothing can run: the one answer that says the deployment is not running automations. */
const NOTHING_RUNS = {
  triggers: [
    { key: 'job.posted', domain: 'jobs', isAvailable: false, unavailableReason: 'Switched off', requiredCapability: null, allowedOwners: null },
  ],
  conditions: [],
  actions: [
    { key: 'notify.self', domain: 'notify', isAvailable: false, unavailableReason: 'Switched off', requiredCapability: null, allowedOwners: null },
  ],
};

/** A catalogue with every part the app has, in which all but the refused can run. */
const runsAllBut = (refused: string) => {
  const entries = (parts: { key: string }[]) =>
    parts.map(({ key }) => ({
      key, domain: null, isAvailable: key !== refused, unavailableReason: null, requiredCapability: null, allowedOwners: null,
    }));
  return { triggers: entries(TRIGGER_CATALOG), conditions: entries(CONDITION_CATALOG), actions: entries(ACTION_CATALOG) };
};

const NO_TRIGGERS = 'There are no triggers available for this kind of automation.';
const NOT_RUNNING = /This deployment is not running automations/;
const RUNNING_UNCHECKED = 'We could not check whether automations are running at the moment.';
const never = () => new Promise<never>(() => undefined);

let mock: MockAdapter;

beforeEach(() => {
  mockParams = {};
  mock = new MockAdapter(apiClient);
  setOnline(true);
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
  setOnline(true);
});

function setOnline(online: boolean) {
  useConnectivityStore.setState({ isOnline: online, source: online ? 'assumed' : 'observed', lastSuccessAt: null });
  onlineManager.setOnline(online);
}

function newClient() {
  // `retryDelay: 0`: these hooks retry a read nothing answered, on purpose, and
  // the test should not wait for it.
  return new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } });
}

function renderWith(node: React.ReactElement, client = newClient()) {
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

const asked = (url: string) => mock.history.get.filter((request) => request.url === url).length;

describe('the builder', () => {
  it('is loading, and claims no triggers, while the capability set is being read', async () => {
    mock.onGet(CAPABILITIES_URL).reply(never);
    renderWith(<AutomationBuilderScreen />);

    await waitFor(() => expect(asked(CAPABILITIES_URL)).toBeGreaterThan(0));
    expect(screen.getByLabelText('Loading triggers')).toBeTruthy();
    expect(screen.queryByText(NO_TRIGGERS)).toBeNull();
  });

  it('says it could not check when the capability read fails, offers Try again, then lists the triggers', async () => {
    mock.onGet(CAPABILITIES_URL).networkError();
    renderWith(<AutomationBuilderScreen />);

    expect(await screen.findByText('We could not check which triggers you can use')).toBeTruthy();
    expect(screen.queryByText(NO_TRIGGERS)).toBeNull();

    mock.onGet(CAPABILITIES_URL).reply(200, { data: ANSWERED });
    fireEvent.press(screen.getByText('Try again'));

    expect(await screen.findByTestId('automation-trigger-picker')).toBeTruthy();
    expect(screen.queryByText('We could not check which triggers you can use')).toBeNull();
  });
});

describe('what Diaspora can run', () => {
  const WAITING = 'Waiting on Diaspora';
  const WILL_RUN = 'This will run whenever its trigger happens.';
  /** A ready-made one, and what sets it off. */
  const READY_MADE = 'guide-updates';
  const ITS_TRIGGER = 'guide.savedChanged';
  /** The marks in the builder on what does not fully work. */
  const marks = () => screen.queryAllByTestId(/^automation-support-(?!CONNECTED)/).map(({ props }) => props.testID);

  let client: QueryClient;
  beforeEach(() => {
    client = newClient();
    mock.onGet(CAPABILITIES_URL).reply(200, { data: ANSWERED });
  });
  // The builder reads the community with a clean-up time of its own, thirty minutes, and Jest would wait for it.
  afterEach(() => client.clear());
  const catalogueIs = (status: string) =>
    waitFor(() => expect(client.getQueryState(automationKeys.catalog())?.status).toBe(status));

  async function openBuilder() {
    mockParams = { template: READY_MADE };
    renderWith(<AutomationBuilderScreen />, client);
    for (const picker of ['automation-trigger-picker', 'automation-action-picker', 'automation-preview']) {
      expect(await screen.findByTestId(picker)).toBeTruthy();
    }
  }

  async function openGallery() {
    renderWith(<AutomationTemplatesScreen />, client);
    expect(await screen.findByTestId(`automation-template-${READY_MADE}`)).toBeTruthy();
  }
  /** The ready-made ones that carry a mark. It is drawn beside what a screen reader does not go to. */
  const markedInGallery = () =>
    screen
      .getAllByTestId(/^automation-template-/)
      .filter((card) => within(card).queryByTestId(/^automation-support-/, { includeHiddenElements: true }))
      .map(({ props }) => props.testID.replace('automation-template-', ''));

  describe.each([
    ['has not said', 'pending', () => mock.onGet(CATALOG_URL).reply(never)],
    ['could not say', 'error', () => mock.onGet(CATALOG_URL).reply(500)],
  ])('while the server %s', (_, status, answer) => {
    it('is not called missing by the builder, in its lists or on its card', async () => {
      answer();
      await openBuilder();
      await catalogueIs(status);

      expect(marks()).toEqual([]);
      expect(screen.queryByText(WAITING)).toBeNull();
      expect(screen.getByText(WILL_RUN)).toBeTruthy();
    });

    it('is not called missing by the gallery', async () => {
      answer();
      await openGallery();
      await catalogueIs(status);

      expect(markedInGallery()).toEqual([]);
    });
  });

  describe.each([
    ['has not said', 'pending', () => mock.onGet(CATALOG_URL).reply(never)],
    ['could not say', 'error', () => mock.onGet(CATALOG_URL).reply(500)],
    // As it did of the five steps that every run skipped (27 Dec 2026).
    ['says that it runs everything', 'success', () => mock.onGet(CATALOG_URL).reply(200, { data: runsAllBut('') })],
  ])('and a step that it does not do, while the server %s', (_, status, answer) => {
    const TELLS = ['notify.self', 'notify.push', 'notify.email'];

    it.each([
      ['something with a date', 'event-reminder', 'event.rsvpConfirmed', [...TELLS, 'reminder.schedule']],
      ['something without one', 'job-alert', 'savedSearch.newMatch', TELLS],
      ['the member', '', 'manual.run', TELLS],
    ])('is not offered by the builder for what is set off by %s', async (_what, template, trigger, offered) => {
      answer();
      mockParams = { template };
      renderWith(<AutomationBuilderScreen />, client);
      expect(await screen.findByTestId('automation-trigger-picker')).toBeTruthy();
      await catalogueIs(status);
      if (!template) fireEvent.press(screen.getByTestId(`automation-trigger-option-${trigger}`));

      const options = screen.getAllByTestId(/^automation-action-option-/);
      expect(options.map(({ props }) => props.testID.replace('automation-action-option-', ''))).toEqual(offered);
    });

    it('is in no ready-made automation, and promised by none', async () => {
      answer();
      await openGallery();
      await catalogueIs(status);

      expect(screen.getByTestId('automation-template-event-changed')).toBeTruthy();
      expect(screen.queryByTestId('automation-template-event-to-calendar')).toBeNull();
      expect(screen.queryByText(/calendar/i, { includeHiddenElements: true })).toBeNull();
    });
  });

  it('is told apart by the builder from what the server says that it cannot', async () => {
    mock.onGet(CATALOG_URL).reply(200, { data: runsAllBut(ITS_TRIGGER) });
    await openBuilder();
    await catalogueIs('success');

    // Its row in the list of triggers, and the card.
    expect(marks()).toHaveLength(2);
    expect(within(screen.getByTestId(`automation-trigger-option-${ITS_TRIGGER}`)).getByText('Coming')).toBeTruthy();
    expect(within(screen.getByTestId('automation-preview')).getByText('Coming')).toBeTruthy();
    expect(screen.getByText(WAITING)).toBeTruthy();
    expect(screen.queryByText(WILL_RUN)).toBeNull();
  });

  it('is told apart by the gallery from what the server says that it cannot', async () => {
    mock.onGet(CATALOG_URL).reply(200, { data: runsAllBut(ITS_TRIGGER) });
    await openGallery();
    await catalogueIs('success');

    await waitFor(() => expect(markedInGallery()).toEqual([READY_MADE]));
  });
});

describe('the trigger picker, told its scope', () => {
  const scope: AutomationScope = {
    ownerKind: 'user',
    ownerId: MEMBER_ID,
    ownerLabel: 'You',
    communityIds: [],
    isCrossCommunity: false,
    countryCodes: [],
    neighbourhoodIds: [],
  };

  it('says an empty list is empty once the capability set has answered', async () => {
    const client = newClient();
    client.setQueryData(automationKeys.capabilities(MEMBER_ID, scopeTokenFor(scope)), ANSWERED);
    renderWith(<TriggerPicker triggers={[]} selectedKey={null} onSelect={() => undefined} scope={scope} />, client);

    expect(await screen.findByText(NO_TRIGGERS)).toBeTruthy();
  });

  it('without its scope, takes the list as it comes', () => {
    renderWith(<TriggerPicker triggers={[]} selectedKey={null} onSelect={() => undefined} />);

    expect(screen.getByText(NO_TRIGGERS)).toBeTruthy();
  });
});

describe('the Automation Center', () => {
  it('claims nothing, and counts nothing, while the support read and the list are being read', async () => {
    for (const url of [...SUPPORT_URLS, LIST_URL]) mock.onGet(url).reply(never);
    renderWith(<AutomationCenterScreen />);

    await waitFor(() => expect(asked(LIST_URL)).toBeGreaterThan(0));
    expect(screen.queryByText(NOT_RUNNING)).toBeNull();
    expect(screen.queryByText(RUNNING_UNCHECKED)).toBeNull();
    expect(screen.queryByText(/in total/)).toBeNull();
  });

  it('says it could not check when the support read fails, offers Try again, then draws the answer', async () => {
    mock.onGet(LIST_URL).reply(200, { data: { items: [], nextCursor: null, totalCount: 0 } });
    for (const url of SUPPORT_URLS) mock.onGet(url).networkError();
    renderWith(<AutomationCenterScreen />);

    expect(await screen.findByText(RUNNING_UNCHECKED)).toBeTruthy();
    expect(screen.queryByText(NOT_RUNNING)).toBeNull();

    // The deployment answers, and says nothing can run: now it may be said.
    mock.onGet(CAPABILITIES_URL).reply(200, { data: ANSWERED });
    mock.onGet(CATALOG_URL).reply(200, { data: NOTHING_RUNS });
    fireEvent.press(screen.getByText('Try again'));

    expect(await screen.findByText(NOT_RUNNING)).toBeTruthy();
    expect(screen.queryByText(RUNNING_UNCHECKED)).toBeNull();
  });

  it('says so too where only the list of what Diaspora can run did not come', async () => {
    mock.onGet(LIST_URL).reply(200, { data: { items: [], nextCursor: null, totalCount: 0 } });
    mock.onGet(CAPABILITIES_URL).reply(200, { data: ANSWERED });
    mock.onGet(CATALOG_URL).reply(500);
    renderWith(<AutomationCenterScreen />);

    expect(await screen.findByText(RUNNING_UNCHECKED)).toBeTruthy();
    expect(screen.queryByText(NOT_RUNNING)).toBeNull();
  });
});

describe('the settings', () => {
  const COMING = 'Coming';
  const NOT_AVAILABLE = /Automations are not available yet/;

  it('do not call it ready that Diaspora writes to a calendar', async () => {
    mock.onGet(CAPABILITIES_URL).reply(200, { data: ANSWERED });
    mock.onGet(CATALOG_URL).reply(200, { data: runsAllBut('') });
    renderWith(<AutomationSettingsScreen />);

    expect(await screen.findByLabelText('Running them automatically. Ready.')).toBeTruthy();
    expect(screen.queryByText(/calendar/i)).toBeNull();
  });

  it.each([
    ['what the member may do', CAPABILITIES_URL],
    ['what Diaspora can run', CATALOG_URL],
  ])('call nothing missing when %s could not be read, offer Try again, then draw the answer', async (_, failing) => {
    mock.onGet(CAPABILITIES_URL).reply(200, { data: ANSWERED });
    mock.onGet(CATALOG_URL).reply(200, { data: NOTHING_RUNS });
    mock.onGet(failing).reply(500);
    renderWith(<AutomationSettingsScreen />);

    expect(await screen.findByText(RUNNING_UNCHECKED)).toBeTruthy();
    expect(screen.queryByText(COMING)).toBeNull();
    expect(screen.queryByText(NOT_AVAILABLE)).toBeNull();

    // The deployment answers, and says nothing can run: now it may be said.
    mock.onGet(failing).reply(200, { data: failing === CATALOG_URL ? NOTHING_RUNS : ANSWERED });
    fireEvent.press(screen.getByText('Try again'));

    expect(await screen.findByText(NOT_AVAILABLE)).toBeTruthy();
    expect(screen.getAllByText(COMING).length).toBeGreaterThan(0);
    expect(screen.queryByText(RUNNING_UNCHECKED)).toBeNull();
    // What the member may do is on this screen too, and was asked again.
    expect(await screen.findByText(/^Up to \d+ active automations$/)).toBeTruthy();
  });
});
