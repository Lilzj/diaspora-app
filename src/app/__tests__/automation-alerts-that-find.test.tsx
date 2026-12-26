/**
 * An alert for a new home or a new job asks for what the server can compare — 24 Dec 2026.
 *
 * "Tell me when a job I would want is posted" had a text box for the kind of work, which said "e.g. Software". The
 * server compares the key of a category, such as `skilled-trades`, so an alert with an answer in that box would never
 * have found a job. A home was looked for by the name of an area and no country, and there is a Victoria in many.
 *
 * This is the real screen and hooks, on the real API client, with a stand-in for the platform that keeps what it is
 * sent. The lists are the platform's own, shortened.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { standInPlatform, type StandInPlatform } from '@/lib/automation/__tests__/support/stand-in-platform';
import { askableCondition } from '@/lib/automation/category-choices';
import { conditionDefinition } from '@/lib/automation/conditions';
import { describeCondition } from '@/lib/automation/dependencies';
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

const SAVE = 'Save and turn on';
const JOBS = 'job-alert';
const HOMES = 'housing-alert';
const NEW_MATCH = 'Something new matches what I am looking for';
const GONE = 'Something I am watching is no longer available';
const COULD_NOT_LOAD = /^We could not load the other kinds just now/;

const JOB_CATEGORIES = [
  { categoryId: '1', key: 'technology', name: 'Technology', order: 2, isActive: true },
  { categoryId: '2', key: 'skilled-trades', name: 'Skilled trades', order: 1, isActive: true },
];
const HOME_TYPES = [
  { typeId: '1', key: 'apartment', name: 'Apartment', isShared: false, isTemporary: false, order: 1, isActive: true },
  { typeId: '2', key: 'shared-room', name: 'Shared room', isShared: true, isTemporary: false, order: 2, isActive: true },
];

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
  mock.onGet('/jobs/categories').reply(200, { data: JOB_CATEGORIES });
  mock.onGet('/housing/accommodation-types').reply(200, { data: HOME_TYPES });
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
  // With nothing chosen it can only be a draft.
  await screen.findByRole('button', { name: template ? SAVE : 'Save as a draft' });
}

const press = (role: 'button' | 'radio' | 'checkbox', name: string) =>
  fireEvent.press(screen.getAllByRole(role, { name })[0]);

function chooseCountry(name: string) {
  fireEvent.changeText(screen.getAllByLabelText('Search for a country')[0], name);
  press('button', `Choose ${name}`);
}

/** What the platform was sent to look for. */
async function savedConditions() {
  press('button', SAVE);
  await waitFor(() => expect(mockReplace).toHaveBeenCalled());
  expect(platform.saved).toHaveLength(1);

  return platform.saved[0].sent.conditions;
}

const offered = () => {
  press('button', 'Add a condition');

  return ['Country', 'Neighbourhood', 'Category', 'Price is below', 'Price is above', 'Community', 'Distance from a place']
    .filter((name) => screen.queryByRole('button', { name }));
};

describe('an alert for a new job', () => {
  it('has the kinds of work to choose from, and sends the key of the one that is chosen', async () => {
    await openBuilder(JOBS);
    chooseCountry('Mauritius');
    await screen.findByRole('radio', { name: 'Skilled trades' });

    press('radio', 'Skilled trades');

    expect(screen.getByText(/^Category .*Skilled trades$/)).toBeTruthy();
    expect(await savedConditions()).toMatchObject([
      { key: 'country', operator: 'equals', value: 'MU' },
      { key: 'category', operator: 'includes', value: 'skilled-trades' },
    ]);
  });

  it('takes several, under "is one of"', async () => {
    await openBuilder(JOBS);
    chooseCountry('Mauritius');
    await screen.findByRole('radio', { name: 'Skilled trades' });
    press('radio', 'Skilled trades');

    fireEvent.press(within(screen.getByTestId('automation-condition-c2')).getByRole('checkbox', { name: 'Technology' }));

    expect(await savedConditions()).toMatchObject([
      { key: 'country' },
      { key: 'category', operator: 'includes', value: 'skilled-trades,technology' },
    ]);
  });

  it('is about any kind until one is chosen, and again when that is undone', async () => {
    await openBuilder(JOBS);
    chooseCountry('Mauritius');
    await screen.findByRole('radio', { name: 'Technology' });
    expect(screen.getByRole('radio', { name: 'Any kind' })).toBeChecked();

    press('radio', 'Technology');
    expect(screen.getByRole('radio', { name: 'Any kind' })).not.toBeChecked();
    press('radio', 'Any kind');

    expect(await savedConditions()).toMatchObject([{ key: 'country', value: 'MU' }]);
    expect(platform.saved[0].sent.conditions).toHaveLength(1);
  });

  it('says so when the kinds do not load, and can be saved for every kind', async () => {
    mock.onGet('/jobs/categories').reply(500);
    await openBuilder(JOBS);

    expect(await screen.findByText(COULD_NOT_LOAD)).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Any kind' })).toBeChecked();
    // Never a box to type in: whatever is typed there finds nothing.
    expect(screen.queryByLabelText('What kind of work?')).toBeNull();
    expect(offered()).toEqual(['Neighbourhood']);

    chooseCountry('Mauritius');
    expect(await savedConditions()).toHaveLength(1);
  });

  it('keeps the kinds it has when reading them again fails', async () => {
    client.setQueryData(['jobs', 'categories'], JOB_CATEGORIES, { updatedAt: 1 });
    mock.onGet('/jobs/categories').reply(500);
    await openBuilder(JOBS);
    await waitFor(() => expect(client.getQueryState(['jobs', 'categories'])?.status).toBe('error'));

    expect(screen.getByRole('radio', { name: 'Skilled trades' })).toBeTruthy();
    expect(screen.queryByText(COULD_NOT_LOAD)).toBeNull();
  });

  it('is not asked for a price, which no job has', async () => {
    await openBuilder(JOBS);
    await screen.findByRole('radio', { name: 'Technology' });

    expect(offered()).toEqual(['Neighbourhood', 'Category']);
  });

  it('still looks for a job, with the same answers, when what sets it off is pressed again', async () => {
    await openBuilder(JOBS);
    chooseCountry('Mauritius');

    press('radio', NEW_MATCH);

    expect(await savedConditions()).toMatchObject([{ key: 'country', value: 'MU' }]);
    expect(platform.saved[0].sent.trigger.parameters).toBe('{"subject":"jobs"}');
  });

  it('looks for a job again when they choose something else and come back', async () => {
    await openBuilder(JOBS);
    press('radio', GONE);
    fireEvent.press(await screen.findByRole('button', { name: 'Change it' }));
    // The answer is taken once the question has gone.
    await waitFor(() => expect(screen.getByRole('radio', { name: GONE })).toBeChecked());
    press('radio', NEW_MATCH);

    chooseCountry('Mauritius');
    press('checkbox', 'Tell me');

    expect(await savedConditions()).toMatchObject([{ key: 'country', value: 'MU' }]);
    expect(platform.saved[0].sent.trigger).toEqual({ key: 'savedSearch.newMatch', parameters: '{"subject":"jobs"}' });
  });
});

describe('an alert for a new home', () => {
  it('asks for the country, the areas in it and the price', async () => {
    await openBuilder(HOMES);

    chooseCountry('Mauritius');
    fireEvent.changeText(screen.getByLabelText('Which areas?'), 'Curepipe, Vacoas');
    fireEvent.changeText(screen.getByLabelText('Only homes that cost less than'), '20000');

    expect(await savedConditions()).toMatchObject([
      { key: 'country', operator: 'equals', value: 'MU' },
      { key: 'neighbourhood', operator: 'includes', value: 'Curepipe, Vacoas' },
      { key: 'priceBelow', operator: 'lessThan', value: '20000' },
    ]);
  });

  it('can be about one kind of home, from the list of the platform', async () => {
    await openBuilder(HOMES);
    chooseCountry('Mauritius');
    fireEvent.changeText(screen.getByLabelText('Which areas?'), 'Curepipe');
    await waitFor(() => expect(mock.history.get.map((request) => request.url)).toContain('/housing/accommodation-types'));

    expect(offered()).toEqual(['Category', 'Price is below', 'Price is above']);
    press('button', 'Category');
    press('radio', 'Shared room');

    expect(await savedConditions()).toMatchObject([
      { key: 'country' },
      { key: 'neighbourhood' },
      { key: 'category', operator: 'equals', value: 'shared-room' },
    ]);
  });
});

describe('an automation about saved searches', () => {
  // Nor for a category: homes, jobs and listings each have a list of their own.
  it.each([
    [NEW_MATCH, ['Country', 'Neighbourhood', 'Price is below', 'Price is above']],
    [GONE, ['Country', 'Neighbourhood']],
  ])('is asked for nothing that could never be met under "%s"', async (trigger, conditions) => {
    await openBuilder();
    press('radio', trigger);

    expect(offered()).toEqual(conditions);
  });
});

describe('a category', () => {
  it.each([
    ['skilled-trades', 'Category is one of Skilled trades'],
    // Several, as the builder holds them and as the platform sends them back.
    [['skilled-trades', 'technology'], 'Category is one of Skilled trades, Technology'],
    ['skilled-trades,technology', 'Category is one of Skilled trades, Technology'],
  ])('is read in words: %j', (value, words) => {
    expect(describeCondition({ key: 'category', operator: 'includes', value })).toBe(words);
  });

  it('is asked for as before where nothing is looked for', () => {
    const category = conditionDefinition('category');

    expect(askableCondition(category, { key: 'guide.published', parameters: {} }, null)).toBe(category);
  });
});
