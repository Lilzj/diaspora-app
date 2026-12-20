/**
 * The automation screens claim nothing about the catalogue before it answers —
 * 20 Dec 2026.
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
 * The real hooks run against the real API client.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { TriggerPicker } from '@/components/automation';
import { automationKeys, scopeTokenFor } from '@/lib/automation/query-keys';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import type { AutomationAccess, AutomationScope } from '@/types/automation';
import AutomationBuilderScreen from '../automation/create';
import AutomationCenterScreen from '../automation/index';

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

const NO_TRIGGERS = 'There are no triggers available for this kind of automation.';
const NOT_RUNNING = /This deployment is not running automations/;
const RUNNING_UNCHECKED = 'We could not check whether automations are running at the moment.';
const never = () => new Promise<never>(() => undefined);

let mock: MockAdapter;

beforeEach(() => {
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
});
