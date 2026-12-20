/**
 * "You can only edit your own business" is an answer, and only an answer draws it
 * — 20 Dec 2026.
 *
 * The edit screen drew one refusal for three different facts: the business was
 * read and is somebody else's, the business is gone, and the read failed. So a
 * dropped connection told an owner they could only edit their own business
 * while they were trying to edit it (`docs/audits/held-reads-audit.md`, a local
 * file).
 *
 * The real hook runs against the real API client, so the status code decides.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { ThemeProvider } from '@/design-system';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import EditProviderScreen from '../provider/edit/[id]';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads the whole screen through real hooks; it can take
// longer than the default five seconds on a cold run.
jest.setTimeout(30000);

const PROVIDER_ID = '01a05770-33f2-7600-8000-0000000000e1';
const PROVIDER_URL = `/providers/${PROVIDER_ID}`;
const SOMEBODY_ELSES = {
  providerId: PROVIDER_ID,
  name: 'Mama Put Kitchen',
  providerType: 'Business',
  deliveryMode: 'InPerson',
  category: { slug: 'food', name: 'Food' },
  tags: [],
  services: [],
  gallery: [],
  coverMedia: null,
  contactMethods: [],
  location: null,
  profile: null,
  viewerState: { canManage: false },
};

const REFUSAL = 'You can only edit your own business.';

let mock: MockAdapter;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  setOnline(true);
  // `status` as well: an unknown status starts the keystore restore on the first
  // request, which finds no session and signs the member out mid-test.
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: 'member-1', accountState: 'DiasporaVerified' } as never,
  });
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: PROVIDER_ID });
});

afterEach(() => {
  mock.restore();
  setOnline(true);
});

function setOnline(online: boolean) {
  useConnectivityStore.setState({ isOnline: online, source: online ? 'assumed' : 'observed', lastSuccessAt: null });
  onlineManager.setOnline(online);
}

function renderEditor() {
  // `retryDelay: 0`: the hook retries a read nothing answered once, on purpose,
  // and the test should not wait a second for it.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } });

  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <EditProviderScreen />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

it('says the business could not be loaded when the read fails, offers Try again, and never refuses', async () => {
  mock.onGet(PROVIDER_URL).networkError();
  renderEditor();

  expect(await screen.findByText('Could not load this business')).toBeTruthy();
  expect(screen.queryByText(REFUSAL)).toBeNull();

  // Try again reads it again, and what the read says is drawn.
  mock.onGet(PROVIDER_URL).reply(200, { data: SOMEBODY_ELSES });
  fireEvent.press(screen.getByText('Try again'));

  expect(await screen.findByText(REFUSAL)).toBeTruthy();
  expect(screen.queryByText('Could not load this business')).toBeNull();
});

it('says the business could not be found only on a 404', async () => {
  mock.onGet(PROVIDER_URL).reply(404, { title: 'Not found', status: 404 });
  renderEditor();

  expect(await screen.findByText('We could not find this business')).toBeTruthy();
  expect(screen.queryByText(REFUSAL)).toBeNull();
  expect(screen.queryByText('Try again')).toBeNull();
});

it('refuses when the business was read and is somebody else’s', async () => {
  mock.onGet(PROVIDER_URL).reply(200, { data: SOMEBODY_ELSES });
  renderEditor();

  expect(await screen.findByText(REFUSAL)).toBeTruthy();
  expect(screen.queryByText('Could not load this business')).toBeNull();
});
