/**
 * The builder asks only for what the server can answer, and in the server's words — 26 Dec 2026.
 *
 * It asked which community an event is in, how far away it is and what kind of lead came in, and the server knows none
 * of those when it runs the automation. It asked for a category in a text box, and compared it with a key. An
 * automation with one of them was saved, read as on, and never ran.
 *
 * What the server knows is compared with its source in `automation-conditions-drift.test.ts`. This is the real screen
 * and hooks, on the real API client, with a stand-in for the platform that keeps what it is sent.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { standInPlatform, type StandInPlatform } from '@/lib/automation/__tests__/support/stand-in-platform';
import { templateWithChoices } from '@/lib/automation/category-choices';
import { describeCondition } from '@/lib/automation/dependencies';
import { templateById } from '@/lib/automation/templates';
import { triggersForOwner } from '@/lib/automation/triggers';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import { noAutomationAccess } from '@/types/automation';
import AutomationBuilderScreen from '../automation/create';

let mockParams: Record<string, string> = {};
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useLocalSearchParams: () => mockParams,
  router: { push: jest.fn(), replace: (...args: unknown[]) => mockReplace(...args) },
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads the whole screen through real hooks; it can take
// longer than the default five seconds on a cold run.
jest.setTimeout(30000);

const NEW_EVENT = 'A new event is posted';
const STARTING_SOON = 'An event is starting soon';
const REGISTERED = 'I register for an event';
const NEW_GUIDE = 'A new guide is published';
const UPDATE = 'A community update is posted';
const JOB_CLOSING = 'A job is about to close';
const SAVE = 'Save and turn on';

const LISTS: Record<string, unknown> = {
  '/community-life/catalogue': {
    organizationTypes: [],
    eventCategories: [
      { key: 'worship-service', name: 'Worship service', facets: [], order: 1, isActive: true },
      { key: 'sports', name: 'Sports', facets: [], order: 2, isActive: true },
    ],
    facets: [],
  },
  '/guides/categories': [
    { categoryId: '1', key: 'immigration', name: 'Immigration & visas', order: 1, isActive: true, parentKey: null },
    { categoryId: '2', key: 'retired', name: 'No longer used', order: 2, isActive: false, parentKey: null },
  ],
  '/community/posts/categories': [{ key: 'marketPrices', label: 'Market prices' }],
  '/jobs/categories': [{ categoryId: '1', key: 'skilled-trades', name: 'Skilled trades', order: 1, isActive: true }],
};

let mock: MockAdapter;
let client: QueryClient;
let platform: StandInPlatform;

beforeEach(() => {
  mockReplace.mockClear();
  mock = new MockAdapter(apiClient);
  platform = standInPlatform(mock);
  mock.onGet('/automations/capabilities').reply(200, {
    data: { ...noAutomationAccess(), provenance: 'server', canViewAutomations: true, canCreatePersonal: true },
  });
  for (const [route, data] of Object.entries(LISTS)) mock.onGet(route).reply(200, { data });
  client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } });
  useConnectivityStore.setState({ isOnline: true, source: 'assumed', lastSuccessAt: null });
  // `status` as well: an unknown status starts the keystore restore on the first
  // request, which finds no session and signs the member out mid-test.
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: '01a05770-33f2-7600-8000-0000000000f2', accountState: 'DiasporaVerified' } as never,
  });
});

afterEach(() => {
  mock.restore();
  client.clear();
});

async function openBuilder(template?: string) {
  mockParams = template ? { template } : {};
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
  await screen.findByRole('button', { name: template ? SAVE : 'Save as a draft' });
}

const press = (role: 'button' | 'radio' | 'checkbox', name: string) =>
  fireEvent.press(screen.getAllByRole(role, { name })[0]);

async function savedConditions() {
  press('button', SAVE);
  await waitFor(() => expect(mockReplace).toHaveBeenCalled());

  return platform.saved[0].sent.conditions;
}

describe('a kind of thing', () => {
  it.each([
    [NEW_EVENT, 'Kind of event', 'Worship service', { key: 'eventType', operator: 'equals', value: 'worship-service' }],
    [STARTING_SOON, 'Category', 'Sports', { key: 'category', operator: 'equals', value: 'sports' }],
    [NEW_GUIDE, 'Category', 'Immigration & visas', { key: 'category', operator: 'equals', value: 'immigration' }],
    [UPDATE, 'Category', 'Market prices', { key: 'category', operator: 'equals', value: 'marketPrices' }],
    [JOB_CLOSING, 'Category', 'Skilled trades', { key: 'category', operator: 'equals', value: 'skilled-trades' }],
  ])('is chosen from the list of the platform under "%s"', async (trigger, condition, choice, sent) => {
    await openBuilder();
    press('radio', trigger);
    press('checkbox', 'Tell me');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add a condition' })).toBeTruthy());
    press('button', 'Add a condition');

    fireEvent.press(await screen.findByRole('button', { name: condition }));
    press('radio', choice);

    expect(screen.queryByRole('radio', { name: 'No longer used' })).toBeNull();
    expect(await savedConditions()).toMatchObject([sent]);
  });

  it('is not asked for while its list cannot be read, and the rest still is', async () => {
    mock.onGet('/community-life/catalogue').reply(500);
    await openBuilder();
    press('radio', NEW_EVENT);
    await waitFor(() => expect(mock.history.get.map(({ url }) => url)).toContain('/community-life/catalogue'));
    press('button', 'Add a condition');

    expect(screen.getByRole('button', { name: 'Country' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Kind of event' })).toBeNull();
  });
});

describe('what the server does not know', () => {
  it('is not asked for: not the community, the area, the distance or the time of an event', async () => {
    await openBuilder();
    press('radio', STARTING_SOON);
    press('button', 'Add a condition');

    for (const name of ['Community', 'Neighbourhood', 'Distance from a place', 'Day of the week', 'Time of day']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
  });

  it('leaves no empty question behind', async () => {
    await openBuilder();
    press('radio', REGISTERED);

    expect(screen.getByRole('radio', { name: REGISTERED })).toBeChecked();
    expect(screen.queryByText('Narrow it down (optional)')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add a condition' })).toBeNull();
  });

  it('is no reason to offer a trigger that is about nothing else', () => {
    const employers = triggersForOwner('employer').map(({ key }) => key);

    expect(employers).toContain('job.applicationSubmitted');
    expect(employers).not.toContain('job.applicationThreshold');
  });
});

describe('the state of an application', () => {
  it.each([
    ['My application status changes', 'Being reviewed', 'UnderReview', 'Lease signed'],
    ['My housing application status changes', 'Lease signed', 'LeaseSigned', 'Being reviewed'],
  ])('has the words for what it is about under "%s"', async (trigger, choice, value, other) => {
    await openBuilder();
    press('radio', trigger);
    press('checkbox', 'Tell me');
    press('button', 'Add a condition');
    press('button', 'Application status');

    expect(screen.queryByRole('radio', { name: other })).toBeNull();
    press('radio', choice);

    expect(await savedConditions()).toMatchObject([{ key: 'applicationStatus', operator: 'equals', value }]);
  });

  it('is read in words, also when it is one of several', () => {
    const said = (value: unknown) => describeCondition({ key: 'applicationStatus', operator: 'includes', value });

    expect(said('OfferExtended,Accepted')).toBe('Application status is one of Offer made, Accepted');
    // One that was saved with a word of this app's own is shown as it is.
    expect(said('reviewing')).toBe('Application status is one of reviewing');
  });
});

describe('the ready-made ones', () => {
  it('tell a member about every update until they choose otherwise', async () => {
    await openBuilder('community-updates-for-me');

    expect(screen.getByRole('radio', { name: 'Everything' })).toBeChecked();
    expect(await savedConditions()).toEqual([]);
  });

  it('can be about urgent updates, by the word that the server has for them', async () => {
    await openBuilder('community-updates-for-me');
    press('radio', 'Urgent only');

    expect(await savedConditions()).toMatchObject([{ key: 'urgency', operator: 'equals', value: 'urgent' }]);
  });

  it('ask a community what kind of event to tell its members about, and not where', () => {
    const template = templateById('community-event-notice');
    const [question, ...others] = templateWithChoices(template!, {
      choices: [{ value: 'sports', label: 'Sports' }],
      isUnavailable: false,
    }).fields;

    expect(others).toEqual([]);
    expect(question.choices?.map(({ label }) => label)).toEqual(['Any kind', 'Sports']);
    expect(template?.conditions).toMatchObject([{ key: 'eventType', operator: 'includes', value: null }]);
  });
});
