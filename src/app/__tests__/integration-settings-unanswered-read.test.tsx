/**
 * The integration screens draw the member's settings only once they have been read — 20 Dec 2026.
 *
 * Each hook behind these screens stood something in for an answer it did not
 * have: the default calendar settings, an empty device list, no email state, and
 * a status for every integration worked out from no data. While a read was held,
 * because the app believed it was offline, and after one failed, the screens drew
 * those as the member's own: "Ask me every time", "No devices are registered for
 * notifications yet.", "No email address on your account", "Not connected". The
 * held-read audit found all four (`docs/audits/held-reads-audit.md`, a local
 * file), and a fourth sweep with every read failing found the claims still made.
 *
 * The real hooks run against the real API client.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import IntegrationsScreen from '../settings/integrations/index';
import EmailIntegrationScreen from '../settings/integrations/email';
import CalendarIntegrationScreen from '../settings/integrations/calendar';
import PushIntegrationScreen from '../settings/integrations/push';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads a whole screen through real hooks; it can take longer
// than the default five seconds on a cold run.
jest.setTimeout(30000);

const CONNECTIONS_URL = '/integrations/connections';
const CAPABILITIES_URL = '/financial/capabilities';
const DEVICES_URL = '/notifications/devices';
const PREFERENCES_URL = '/notifications/preferences';
const EMAIL_URL = '/auth/email';
const CALENDAR_SETTINGS_URL = '/integrations/calendar/settings';

const CAPABILITIES = {
  gateways: ['stripe'],
  supportedMethods: ['Card'],
  currencies: [],
  currencyConversionEnabled: false,
  payoutsEnabled: false,
  payoutCountries: [],
  fraudAssessmentEnabled: false,
  searchProjectionEnabled: false,
};

const PREFERENCES = {
  inApp: true,
  push: true,
  email: true,
  sms: false,
  digest: 'None',
  quietHours: null,
  communication: { allowsMarketing: false },
  categories: [],
};

const NO_ADDRESS = {
  address: '',
  isVerified: false,
  verificationSentAt: null,
  verificationExpiresAt: null,
  cooldownSeconds: 0,
  deliveryState: 'ok',
  pendingAddress: null,
};

const CALENDAR_SETTINGS = {
  enabled: true,
  defaultCalendarId: null,
  defaultProvider: null,
  autoExportRsvps: false,
  twoWaySyncEnabled: false,
  syncFrequency: 'manual',
  defaultReminderMinutes: [60],
  timeZoneBehaviour: 'eventTimeZone',
  conflictBehaviour: 'skip',
};

let mock: MockAdapter;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  // `status` too: a first request finding it 'unknown' starts a restore, which
  // finds no stored session and signs the member out.
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: 'member-1', accountState: 'DiasporaVerified', residenceCountry: 'GB' } as never,
  });
  setOnline(true);
});

afterEach(() => {
  mock.restore();
  setOnline(true);
  useAuthStore.setState({ status: 'unknown', isAuthenticated: false, user: null });
});

/** What the app does: the store and React Query's online manager move together. */
function setOnline(online: boolean) {
  useConnectivityStore.setState({ isOnline: online, source: online ? 'assumed' : 'observed', lastSuccessAt: null });
  onlineManager.setOnline(online);
}

function renderScreen(Screen: React.ComponentType) {
  // `retryDelay: 0`: the integration reads retry a failure that nothing
  // answered, on purpose, and the test should not wait for them.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } });

  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <Screen />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

const asked = (url: string) => mock.history.get.filter((request) => request.url === url).length;

/** Presses "Try again" and waits for the read to go out once more. */
async function expectTryAgainAsks(url: string) {
  const before = asked(url);
  fireEvent.press(screen.getByText('Try again'));
  await waitFor(() => expect(asked(url)).toBeGreaterThan(before));
}

describe('the integrations list', () => {
  function serveSupport() {
    mock.onGet(CAPABILITIES_URL).reply(200, { data: CAPABILITIES });
    mock.onGet(DEVICES_URL).reply(200, { data: [] });
    mock.onGet(PREFERENCES_URL).reply(200, { data: PREFERENCES });
  }

  it('says the integrations could not be loaded, offers to ask again, and draws no status', async () => {
    mock.onGet(CONNECTIONS_URL).networkError();
    serveSupport();
    renderScreen(IntegrationsScreen);

    expect(await screen.findByText('Your integrations could not be loaded')).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.queryByText('Not connected')).toBeNull();
    expect(screen.queryByText('Working')).toBeNull();
    expect(screen.queryByTestId('integration-row-calendar.device')).toBeNull();

    await expectTryAgainAsks(CONNECTIONS_URL);
  });

  it('draws every row once both reads have answered', async () => {
    mock.onGet(CONNECTIONS_URL).reply(200, { data: [] });
    serveSupport();
    renderScreen(IntegrationsScreen);

    expect(await screen.findByTestId('integration-row-calendar.device')).toBeTruthy();
    expect(screen.getByText('Working')).toBeTruthy();
    expect(screen.queryByText('Your integrations could not be loaded')).toBeNull();
  });

  it('while the reads are held, is still loading, and draws no status', async () => {
    mock.onGet(CONNECTIONS_URL).reply(200, { data: [] });
    serveSupport();
    setOnline(false);
    renderScreen(IntegrationsScreen);

    expect(await screen.findByLabelText('Loading your integrations')).toBeTruthy();
    expect(screen.queryByText('Not connected')).toBeNull();
    expect(screen.queryByTestId('integration-row-calendar.device')).toBeNull();
    expect(asked(CONNECTIONS_URL)).toBe(0);
  });

  it('says push and email went wrong when their own reads failed, not that they are off', async () => {
    mock.onGet(CONNECTIONS_URL).reply(200, { data: [] });
    mock.onGet(CAPABILITIES_URL).reply(200, { data: CAPABILITIES });
    mock.onGet(DEVICES_URL).networkError();
    mock.onGet(PREFERENCES_URL).networkError();
    renderScreen(IntegrationsScreen);

    const push = within(await screen.findByTestId('integration-row-push.expo'));
    const email = within(screen.getByTestId('integration-row-email.platform'));
    expect(push.getByText('Something went wrong')).toBeTruthy();
    expect(email.getByText('Something went wrong')).toBeTruthy();
    for (const row of [push, email]) {
      expect(row.queryByText('Not connected')).toBeNull();
      expect(row.queryByText('Not available on this device')).toBeNull();
    }
  });
});

describe('email', () => {
  it('says the address could not be loaded, offers to ask again, and never that there is none', async () => {
    mock.onGet(EMAIL_URL).networkError();
    mock.onGet(PREFERENCES_URL).reply(200, { data: PREFERENCES });
    renderScreen(EmailIntegrationScreen);

    expect(await screen.findByText('Your email address could not be loaded')).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.queryByText('No email address on your account')).toBeNull();
    expect(screen.queryByText(/in this build/)).toBeNull();

    await expectTryAgainAsks(EMAIL_URL);
  });

  it('still says there is no address when the server says so', async () => {
    mock.onGet(EMAIL_URL).reply(200, { data: NO_ADDRESS });
    mock.onGet(PREFERENCES_URL).reply(200, { data: PREFERENCES });
    renderScreen(EmailIntegrationScreen);

    expect(await screen.findByText('No email address on your account')).toBeTruthy();
    expect(screen.queryByText('Your email address could not be loaded')).toBeNull();
  });

  it('while the read is held, is still loading, and says nothing about the address', async () => {
    mock.onGet(EMAIL_URL).reply(200, { data: NO_ADDRESS });
    mock.onGet(PREFERENCES_URL).reply(200, { data: PREFERENCES });
    setOnline(false);
    renderScreen(EmailIntegrationScreen);

    expect(await screen.findByLabelText('Loading your email address')).toBeTruthy();
    expect(screen.queryByText('No email address on your account')).toBeNull();
    expect(asked(EMAIL_URL)).toBe(0);
  });
});

describe('calendar', () => {
  it('says the settings could not be loaded, offers to ask again, and draws no default as the member’s', async () => {
    mock.onGet(CALENDAR_SETTINGS_URL).networkError();
    renderScreen(CalendarIntegrationScreen);

    expect(await screen.findByText('Your calendar settings could not be loaded')).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.queryByText('Ask me every time')).toBeNull();
    expect(screen.queryByLabelText('Use each event’s own time zone')).toBeNull();

    await expectTryAgainAsks(CALENDAR_SETTINGS_URL);
  });

  it('still draws the member’s settings when they are read', async () => {
    mock.onGet(CALENDAR_SETTINGS_URL).reply(200, { data: CALENDAR_SETTINGS });
    renderScreen(CalendarIntegrationScreen);

    expect(await screen.findByText('Ask me every time')).toBeTruthy();
    expect(screen.getByLabelText('Use each event’s own time zone')).toBeTruthy();
  });

  it('while the read is held, is still loading, and draws no default as the member’s', async () => {
    mock.onGet(CALENDAR_SETTINGS_URL).reply(200, { data: CALENDAR_SETTINGS });
    setOnline(false);
    renderScreen(CalendarIntegrationScreen);

    expect(await screen.findByLabelText('Loading your calendar settings')).toBeTruthy();
    expect(screen.queryByText('Ask me every time')).toBeNull();
    expect(asked(CALENDAR_SETTINGS_URL)).toBe(0);
  });
});

describe('push', () => {
  const NONE = 'No devices are registered for notifications yet.';

  it('says the devices could not be loaded, offers to ask again, and never that there are none', async () => {
    mock.onGet(DEVICES_URL).networkError();
    renderScreen(PushIntegrationScreen);

    expect(await screen.findByText('Your devices could not be loaded')).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.queryByText(NONE)).toBeNull();

    await expectTryAgainAsks(DEVICES_URL);
  });

  it('still says there are none when the server says so', async () => {
    mock.onGet(DEVICES_URL).reply(200, { data: [] });
    renderScreen(PushIntegrationScreen);

    expect(await screen.findByText(NONE)).toBeTruthy();
    expect(screen.queryByText('Your devices could not be loaded')).toBeNull();
  });

  it('while the read is held, is still loading, and says nothing about the devices', async () => {
    mock.onGet(DEVICES_URL).reply(200, { data: [] });
    setOnline(false);
    renderScreen(PushIntegrationScreen);

    expect(await screen.findByLabelText('Loading your devices')).toBeTruthy();
    expect(screen.queryByText(NONE)).toBeNull();
    expect(asked(DEVICES_URL)).toBe(0);
  });
});
