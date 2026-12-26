/**
 * The "Email" switch, and what a member sees after they unsubscribed (24 Dec 2026).
 *
 * The page behind the link in an email says that this can be changed in the app, and nothing in the app
 * showed it: "Jobs" was on, and no emails about jobs came.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import type { NotificationSubscription } from '@/lib/api/notifications-api';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import type {
  CategoryPreference,
  NotificationPreferences,
  UpdateNotificationPreferences,
} from '@/types/notification-preferences';
import EmailIntegrationScreen from '../settings/integrations/email';
import NotificationSettingsScreen from '../settings/notifications';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads a whole screen through real hooks; it can take longer
// than the default five seconds on a cold run.
jest.setTimeout(30000);

const PREFERENCES = '/notifications/preferences';
const SUBSCRIPTIONS = '/notifications/preferences/subscriptions';
const SINCE = '2025-12-23T18:36:00.000Z';

const KINDS = [
  { key: 'security', displayName: 'Security', isMandatory: true },
  { key: 'jobs', displayName: 'Jobs', isMandatory: false },
  { key: 'housing', displayName: 'Housing', isMandatory: false },
];

let mock: MockAdapter;
/** What the server holds for the member, and every change it was sent. */
let emailIsOn: boolean;
let off: Set<string>;
let stopped: Map<string, NotificationSubscription['unsubscribeSource']>;
let sent: UpdateNotificationPreferences[];

const comes = (key: string) => !off.has(key) && !stopped.has(key);

const settings = (): NotificationPreferences => ({
  inApp: true,
  push: true,
  email: emailIsOn,
  categories: KINDS.map(
    (kind, position): CategoryPreference => ({
      ...kind,
      enabled: !off.has(kind.key),
      inApp: true,
      push: true,
      email: comes(kind.key),
      useDigest: false,
      position,
    })
  ),
  communication: {
    doNotDisturb: false,
    quietHoursEnabled: false,
    quietHoursStart: 22,
    quietHoursEnd: 7,
    digestFrequency: 'Daily',
    digestHour: 8,
    digestDayOfWeek: 'Monday',
    language: 'en',
    timeZoneId: 'Europe/London',
    allowsMarketing: false,
    criticalOverrideEnabled: true,
  },
});

const subscriptions = (): NotificationSubscription[] =>
  KINDS.map(({ key, displayName, isMandatory }) => ({
    categoryKey: key,
    displayName,
    isMandatory,
    emailEnabled: comes(key),
    unsubscribedAt: stopped.has(key) ? SINCE : null,
    unsubscribeSource: stopped.get(key) ?? null,
  }));

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  emailIsOn = true;
  off = new Set();
  stopped = new Map();
  sent = [];
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: 'member-1', accountState: 'DiasporaVerified', residenceCountry: 'GB' } as never,
  });

  mock.onGet('/notifications/categories').reply(200, { data: [] });
  mock.onGet('/auth/email').reply(200, { data: { address: 'ama@example.com', isVerified: true } });
  mock.onGet(PREFERENCES).reply(() => [200, { data: settings() }]);
  mock.onGet(SUBSCRIPTIONS).reply(() => [200, { data: subscriptions() }]);
  mock.onPut(PREFERENCES).reply((config) => {
    const patch: UpdateNotificationPreferences = JSON.parse(config.data);
    sent.push(patch);
    emailIsOn = patch.email ?? emailIsOn;
    patch.categoryChannels?.forEach((entry) => entry.email && stopped.delete(entry.categoryKey));
    return [200, { data: settings() }];
  });
});

afterEach(() => {
  mock.restore();
  useAuthStore.setState({ status: 'unknown', isAuthenticated: false, user: null });
});

function draw(page: React.ReactElement) {
  // Nothing is kept: a finished save stays cached for five minutes otherwise, and Jest waits for it.
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 }, mutations: { gcTime: 0 } },
  });

  render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>{page}</NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

async function openSettings() {
  draw(<NotificationSettingsScreen />);
  await screen.findByText('Critical messages always get through');
}

/** Until the unsubscribes have been read, saying nothing about them proves nothing. */
const subscriptionsRead = async () => {
  await waitFor(() => expect(mock.history.get.filter((call) => call.url === SUBSCRIPTIONS)).toHaveLength(1));
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

const YOU_UNSUBSCRIBED = 'You unsubscribed from these emails on 23 Dec 2025.';
const again = (kind: string) => screen.queryByRole('button', { name: `Get emails about ${kind} again` });
// Not `expect(again(…)).toBeNull()`: while it fails it prints the whole element, for seconds, and a wait gets one try.
const isOffered = (kind: string) => again(kind) !== null;

describe('the email switch', () => {
  it('is one change, and says which emails it is about', async () => {
    emailIsOn = false;
    await openSettings();

    expect(screen.getByText(/interviews, offers and receipts\. Never for chats or likes\./)).toBeTruthy();
    fireEvent(screen.getByRole('switch', { name: 'Email' }), 'valueChange', true);

    await waitFor(() => expect(sent).toEqual([{ email: true }]));
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Email' }).props.value).toBe(true));
  });
});

describe('a kind of email the member unsubscribed from', () => {
  it('says since when, under that kind only, and comes again when they ask', async () => {
    stopped.set('jobs', 'emailLink');
    await openSettings();

    expect(await screen.findByText(YOU_UNSUBSCRIBED)).toBeTruthy();
    expect(screen.getByLabelText('You unsubscribed from these emails on 23 December 2025.')).toBeTruthy();
    expect(isOffered('Housing')).toBe(false);

    fireEvent.press(again('Jobs')!);

    await waitFor(() => expect(isOffered('Jobs')).toBe(false));
    expect(sent).toEqual([{ categoryChannels: [{ categoryKey: 'jobs', email: true }] }]);
    expect(screen.queryByText(YOU_UNSUBSCRIBED)).toBeNull();
  });

  it('stays unsubscribed when the general switch is turned on', async () => {
    emailIsOn = false;
    stopped.set('jobs', 'emailLink');
    await openSettings();
    expect(
      await screen.findByText(`${YOU_UNSUBSCRIBED} Email is switched off above, so only the most important ones would come.`)
    ).toBeTruthy();

    fireEvent(screen.getByRole('switch', { name: 'Email' }), 'valueChange', true);

    expect(await screen.findByText(YOU_UNSUBSCRIBED)).toBeTruthy();
    expect(isOffered('Jobs')).toBe(true);
  });

  it('does not blame them when their address refused the mail', async () => {
    stopped.set('jobs', 'bounce');
    await openSettings();

    expect(
      await screen.findByText('We stopped these emails on 23 Dec 2025, because your address did not accept them.')
    ).toBeTruthy();
    expect(screen.queryByText(/You unsubscribed/)).toBeNull();
  });

  it('is not mentioned while the whole kind is off, or when there is none', async () => {
    stopped.set('jobs', 'emailLink');
    off.add('jobs');
    await openSettings();
    await subscriptionsRead();

    expect(screen.queryByText(/unsubscribed/)).toBeNull();
    expect(screen.queryByText(/We could not check/)).toBeNull();
  });

  it('is kept, and says so, when the change is not saved', async () => {
    stopped.set('jobs', 'emailLink');
    await openSettings();
    await screen.findByText(YOU_UNSUBSCRIBED);
    mock.onPut(PREFERENCES).reply(500);

    fireEvent.press(again('Jobs')!);

    expect(await screen.findByText('Not saved')).toBeTruthy();
    expect(screen.getByText(YOU_UNSUBSCRIBED)).toBeTruthy();
  });

  it('is not passed over in silence when it could not be read', async () => {
    stopped.set('jobs', 'emailLink');
    mock.onGet(SUBSCRIPTIONS).reply(500);
    await openSettings();

    expect(await screen.findByText('We could not check which emails you have unsubscribed from.')).toBeTruthy();
    mock.onGet(SUBSCRIPTIONS).reply(() => [200, { data: subscriptions() }]);
    fireEvent.press(screen.getByRole('button', { name: 'Check again which emails you have unsubscribed from' }));

    expect(await screen.findByText(YOU_UNSUBSCRIBED)).toBeTruthy();
    expect(screen.queryByText(/We could not check/)).toBeNull();
  });
});

describe('the email page', () => {
  it('has the same switch, and does not promise that payment emails always come', async () => {
    emailIsOn = false;
    draw(<EmailIntegrationScreen />);

    fireEvent(await screen.findByRole('switch', { name: 'Email notifications' }), 'valueChange', true);

    await waitFor(() => expect(sent).toEqual([{ email: true }]));
    expect(screen.getByText('Emails that come with the switch off')).toBeTruthy();
    expect(screen.queryByText(/payment/i)).toBeNull();
  });

  it('says so when a change is not saved', async () => {
    mock.onPut(PREFERENCES).networkError();
    draw(<EmailIntegrationScreen />);

    fireEvent(await screen.findByRole('switch', { name: 'Email notifications' }), 'valueChange', false);

    expect(await screen.findByText('Not saved')).toBeTruthy();
  });
});
