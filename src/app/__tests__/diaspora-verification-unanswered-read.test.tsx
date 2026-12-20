/**
 * The Diaspora verification form opens only once the app knows what was already sent — 20 Dec 2026.
 *
 * The wizard reads the member's verifications first, so somebody whose documents
 * are with a reviewer, or already approved, is not handed an empty form again.
 * While that read was held, because the app believed it was offline, and after it
 * failed, it had no verifications in it, and the wizard took that for "nothing
 * sent": "Step 1 of 5", a new submission over one that may be waiting. The
 * held-read audit found it (`docs/audits/held-reads-audit.md`, a local file), and
 * a fourth sweep with every read failing found the claim still made.
 *
 * The real hooks run against the real API client.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import DiasporaVerificationWizard from '../verification/diaspora';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads a whole screen through real hooks; it can take longer
// than the default five seconds on a cold run.
jest.setTimeout(30000);

const VERIFICATIONS_URL = '/trust/verifications';

const page = (items: unknown[]) => ({ data: { items, totalCount: items.length, page: 1, pageSize: 20 } });

const WAITING = {
  verificationId: '01a05770-33f2-7600-8000-0000000000e1',
  type: 'Diaspora',
  status: 'Submitted',
  submittedAt: '2026-12-18T10:00:00Z',
};

const FIRST_STEP = 'Step 1 of 5';
const NOT_CHECKED = 'We could not check what you have already sent';

let mock: MockAdapter;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  // `status` too: a first request finding it 'unknown' starts a restore, which
  // finds no stored session and signs the member out.
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: 'member-1', accountState: 'LimitedAccess', residenceCountry: 'GB' } as never,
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

function renderWizard() {
  // `retryDelay: 0`: the trust reads retry a failure that nothing answered once,
  // on purpose, and the test should not wait for it.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0, gcTime: 0 } } });

  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <DiasporaVerificationWizard />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

const asked = () => mock.history.get.filter((request) => request.url === VERIFICATIONS_URL).length;

it.each([
  ['no response at all', () => mock.onGet(VERIFICATIONS_URL).networkError()],
  ['a server failure', () => mock.onGet(VERIFICATIONS_URL).reply(500, {})],
])('after %s, says it could not check, offers to ask again, and offers no form', async (_case, answer) => {
  answer();
  renderWizard();

  expect(await screen.findByText(NOT_CHECKED)).toBeTruthy();
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(screen.queryByText(FIRST_STEP)).toBeNull();
  expect(screen.queryByText('Select Document Type')).toBeNull();

  const before = asked();
  fireEvent.press(screen.getByText('Try again'));
  await waitFor(() => expect(asked()).toBeGreaterThan(before));
});

it('opens the form once the read says nothing was sent', async () => {
  mock.onGet(VERIFICATIONS_URL).reply(200, page([]));
  renderWizard();

  expect(await screen.findByText(FIRST_STEP)).toBeTruthy();
  expect(screen.queryByText(NOT_CHECKED)).toBeNull();
});

it('says a submission is with a reviewer, and offers no form, when the read says one is', async () => {
  mock.onGet(VERIFICATIONS_URL).reply(200, page([WAITING]));
  renderWizard();

  expect(await screen.findByText('Your verification is with a reviewer')).toBeTruthy();
  expect(screen.queryByText(FIRST_STEP)).toBeNull();
});

it('while the read is held, is still checking, and offers no form', async () => {
  mock.onGet(VERIFICATIONS_URL).reply(200, page([]));
  setOnline(false);
  renderWizard();

  expect(await screen.findByLabelText('Checking what you have already sent')).toBeTruthy();
  expect(screen.queryByText(FIRST_STEP)).toBeNull();
  expect(asked()).toBe(0);
});
