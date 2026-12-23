/**
 * A member says when the phone may ring (owner, 23 Dec 2026).
 *
 * News that can wait comes once a day, at an hour they pick, or as it happens. Quiet hours start and end
 * when they say. They were 22:00 to 07:00 for everybody, because no screen could change them.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { phoneUses24HourClock } from '@/lib/platform/clock';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import type { CommunicationPreferences, NotificationPreferences } from '@/types/notification-preferences';
import NotificationSettingsScreen from '../settings/notifications';

jest.mock('@/lib/platform/clock', () => ({
  ...jest.requireActual('@/lib/platform/clock'),
  phoneUses24HourClock: jest.fn(() => true),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads a whole screen through real hooks; it can take longer
// than the default five seconds on a cold run.
jest.setTimeout(30000);

const PREFERENCES = '/notifications/preferences';

const NEW_MEMBER: CommunicationPreferences = {
  doNotDisturb: false,
  quietHoursEnabled: false,
  quietHoursStart: 22,
  quietHoursEnd: 7,
  digestFrequency: 'Daily',
  digestHour: 8,
  digestDayOfWeek: 'Monday',
  language: 'en',
  timeZoneId: 'Indian/Mauritius',
  allowsMarketing: false,
  criticalOverrideEnabled: true,
};

let mock: MockAdapter;
/** What the server holds for the member, and every change it was sent. */
let held: NotificationPreferences;
let sent: Record<string, unknown>[];

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  sent = [];
  jest.mocked(phoneUses24HourClock).mockReturnValue(true);
  // `status` too: a first request finding it 'unknown' starts a restore, which
  // finds no stored session and signs the member out.
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: 'member-1', accountState: 'DiasporaVerified', residenceCountry: 'GB' } as never,
  });
});

afterEach(() => {
  mock.restore();
  useAuthStore.setState({ status: 'unknown', isAuthenticated: false, user: null });
});

/** Draws the screen for a member with these settings, and waits until it has them. */
async function renderFor({ push = true, ...settings }: Partial<CommunicationPreferences> & { push?: boolean } = {}) {
  held = { inApp: true, push, email: false, categories: [], communication: { ...NEW_MEMBER, ...settings } };

  mock.onGet('/notifications/categories').reply(200, { data: [] });
  mock.onGet(PREFERENCES).reply(() => [200, { data: held }]);
  // Changes what a request names and leaves the rest, as the server does.
  mock.onPut(PREFERENCES).reply((config) => {
    const { push: nextPush = held.push, ...patch } = JSON.parse(config.data);
    sent.push(JSON.parse(config.data));
    held = { ...held, push: nextPush, communication: { ...held.communication, ...patch } };
    return [200, { data: held }];
  });

  // Nothing is kept: a finished save stays cached for five minutes otherwise, and Jest waits for it.
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 }, mutations: { gcTime: 0 } },
  });

  render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <NotificationSettingsScreen />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );

  await screen.findByText('Critical messages always get through');
}

const onceADay = () => screen.getByRole('radio', { name: /^Once a day\./ });
const asItHappens = () => screen.getByRole('radio', { name: /^As it happens\./ });
const isChosen = (radio: ReturnType<typeof onceADay>) => radio.props.accessibilityState.checked;
const row = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}\\. `) });

const DAILY = 'Time of your daily notification';
const START = 'Start of your quiet hours';
const END = 'End of your quiet hours';

/** Opens the row's sheet and presses an hour in it. */
function pick(name: string, hour: string) {
  fireEvent.press(row(name));
  fireEvent.press(screen.getByRole('radio', { name: hour }));
}

describe('news that can wait', () => {
  it.each([
    [8, '08:00'],
    [18, '18:00'],
  ])('comes once a day, at the hour the server holds (%i)', async (digestHour, time) => {
    await renderFor({ digestHour });

    expect(isChosen(onceADay())).toBe(true);
    expect(isChosen(asItHappens())).toBe(false);
    expect(screen.getByRole('button', { name: `${DAILY}. ${time}` })).toBeTruthy();
    // Our own word for it, and no member's.
    expect(screen.queryByText(/digest/i)).toBeNull();
  });

  it('moves to the hour that is picked, and changes nothing else', async () => {
    await renderFor();

    pick(DAILY, '18:00');

    await waitFor(() => expect(sent).toEqual([{ digestHour: 18 }]));
    expect(screen.getByRole('button', { name: `${DAILY}. 18:00` })).toBeTruthy();
    // The sheet has closed: its hours are gone.
    expect(screen.queryByRole('radio', { name: '18:00' })).toBeNull();
  });

  it('sends nothing for the hour it already has', async () => {
    await renderFor();

    pick(DAILY, '08:00');
    fireEvent.press(onceADay());
    pick(DAILY, '09:00');

    await waitFor(() => expect(sent).toEqual([{ digestHour: 9 }]));
  });

  it('shows what the server answered, not what was pressed', async () => {
    await renderFor();
    mock.onPut(PREFERENCES).reply(() => [
      200,
      { data: { ...held, communication: { ...held.communication, digestHour: 17 } } },
    ]);

    pick(DAILY, '18:00');

    expect(await screen.findByRole('button', { name: `${DAILY}. 17:00` })).toBeTruthy();
  });

  it('can come as it happens, and once a day again', async () => {
    await renderFor({ digestHour: 18 });

    fireEvent.press(asItHappens());
    await waitFor(() => expect(sent).toEqual([{ digestFrequency: 'Off' }]));
    expect(isChosen(asItHappens())).toBe(true);
    expect(isChosen(onceADay())).toBe(false);
    // Nothing is held for an hour any more, so there is none to pick.
    expect(screen.queryByRole('button', { name: new RegExp(DAILY) })).toBeNull();

    await waitFor(() => expect(onceADay().props.accessibilityState.disabled).toBe(false));
    fireEvent.press(onceADay());
    await waitFor(() => expect(sent).toEqual([{ digestFrequency: 'Off' }, { digestFrequency: 'Daily' }]));
    expect(screen.getByRole('button', { name: `${DAILY}. 18:00` })).toBeTruthy();
  });

  // The first hour of a window is quiet, the last is not, and most windows run past midnight.
  it.each([
    [22, 7, 22, '07:00'],
    [22, 7, 0, '07:00'],
    [22, 7, 6, '07:00'],
    [1, 6, 1, '06:00'],
    [1, 6, 5, '06:00'],
  ])('in quiet hours (%i to %i), says that the one at %i comes at %s', async (start, end, digestHour, comes) => {
    await renderFor({ quietHoursEnabled: true, quietHoursStart: start, quietHoursEnd: end, digestHour });

    expect(
      screen.getByText(`That is in your quiet hours, so it comes at ${comes}, when they end.`)
    ).toBeTruthy();
  });

  it.each([
    [22, 7, 7],
    [22, 7, 21],
    [1, 6, 0],
    [1, 6, 6],
  ])('outside quiet hours (%i to %i), has nothing to add to the one at %i', async (start, end, digestHour) => {
    await renderFor({ quietHoursEnabled: true, quietHoursStart: start, quietHoursEnd: end, digestHour });

    expect(screen.queryByText(/^That is in your quiet hours/)).toBeNull();
  });

  it('says nothing of quiet hours that are off', async () => {
    await renderFor({ digestHour: 6 });

    expect(screen.queryByText(/your quiet hours/)).toBeNull();
    expect(asItHappens().props.accessibilityLabel).toBe(
      'As it happens. Each one arrives on its own. Saved searches still notify you at most once an hour.'
    );
  });

  it('says that what happens in quiet hours waits for their end', async () => {
    await renderFor({ quietHoursEnabled: true });

    expect(asItHappens().props.accessibilityLabel).toBe(
      'As it happens. Each one arrives on its own. In your quiet hours they wait until 07:00. ' +
        'Saved searches still notify you at most once an hour.'
    );
  });

  it('is no choice while push is off', async () => {
    await renderFor({ push: false });

    expect(screen.queryByText('News that can wait')).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
  });
});

describe('quiet hours', () => {
  it('have hours to pick only while they are on', async () => {
    await renderFor();
    expect(screen.queryByRole('button', { name: /your quiet hours\./ })).toBeNull();

    fireEvent(screen.getByRole('switch', { name: 'Quiet hours' }), 'valueChange', true);

    await waitFor(() => expect(sent).toEqual([{ quietHoursEnabled: true }]));
    expect(screen.getByRole('button', { name: `${START}. 22:00` })).toBeTruthy();
    expect(screen.getByRole('button', { name: `${END}. 07:00` })).toBeTruthy();
  });

  it.each([
    [START, '23:00', { quietHoursStart: 23 }, 'No notifications between 23:00 and 07:00.'],
    [END, '06:00', { quietHoursEnd: 6 }, 'No notifications between 22:00 and 06:00.'],
  ])('%s moves to %s, and the other end stays', async (name, hour, patch, words) => {
    await renderFor({ quietHoursEnabled: true });

    pick(name, hour);

    await waitFor(() => expect(sent).toEqual([patch]));
    expect(screen.getByText(words)).toBeTruthy();
  });

  // The server refuses two that are the same: they could mean never, or always.
  it.each([
    [START, '07:00'],
    [END, '22:00'],
  ])('%s cannot be %s, where the other one is', async (name, taken) => {
    await renderFor({ quietHoursEnabled: true });

    fireEvent.press(row(name));

    const hours = screen.getAllByRole('radio', { name: /^\d\d:00$/ }).map((hour) => hour.props.accessibilityLabel);
    expect(hours).toHaveLength(23);
    expect(hours).not.toContain(taken);
  });
});

describe('a change', () => {
  it('shows at once, and is the only one until the server has answered', async () => {
    await renderFor();
    let answer!: (reply: [number, unknown]) => void;
    const answered = new Promise<[number, unknown]>((resolve) => {
      answer = resolve;
    });
    mock.onPut(PREFERENCES).reply(() => answered);

    fireEvent.press(asItHappens());

    expect(isChosen(asItHappens())).toBe(true);
    expect(onceADay().props.accessibilityState.disabled).toBe(true);

    answer([200, { data: { ...held, communication: { ...held.communication, digestFrequency: 'Off' } } }]);
    await waitFor(() => expect(onceADay().props.accessibilityState.disabled).toBe(false));
    expect(isChosen(asItHappens())).toBe(true);
  });

  it.each([
    ['the server fails', () => mock.onPut(PREFERENCES).reply(500)],
    ['nothing answers', () => mock.onPut(PREFERENCES).networkError()],
  ])('goes back and says so when %s', async (_, fail) => {
    await renderFor();
    fail();

    fireEvent.press(asItHappens());

    expect(await screen.findByText('Not saved')).toBeTruthy();
    expect(isChosen(onceADay())).toBe(true);
    expect(isChosen(asItHappens())).toBe(false);
  });

  it('of any other switch goes back and says so too', async () => {
    await renderFor();
    mock.onPut(PREFERENCES).reply(500);
    const push = () => screen.getByRole('switch', { name: 'Push notifications' });

    fireEvent(push(), 'valueChange', false);
    expect(push().props.value).toBe(false);

    expect(await screen.findByText('Not saved')).toBeTruthy();
    expect(push().props.value).toBe(true);
  });
});

it('writes hours the way the phone does', async () => {
  jest.mocked(phoneUses24HourClock).mockReturnValue(false);
  await renderFor({ quietHoursEnabled: true });

  expect(screen.getByText('No notifications between 10:00 pm and 7:00 am.')).toBeTruthy();
  pick(DAILY, '6:00 pm');

  await waitFor(() => expect(sent).toEqual([{ digestHour: 18 }]));
  expect(screen.getByRole('button', { name: `${DAILY}. 6:00 pm` })).toBeTruthy();
});
