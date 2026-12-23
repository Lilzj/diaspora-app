/**
 * Part of an approval is not an approval — 23 Dec 2026.
 *
 * A reviewer can approve part of a check. The owner decided it gives the member nothing until the
 * rest is approved, which is theirs to send. The app counted it as approved: the Trust Centre said
 * so, the forms said "You are verified", and neither named what was missing or would take it.
 *
 * The real hooks run against the real API client.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { router } from 'expo-router';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import type { VerificationStatus, VerificationType } from '@/types/trust';
import TrustCenterScreen from '../profile/trust-center';
import CountryVerificationScreen from '../verification/country';
import DiasporaVerificationWizard from '../verification/diaspora';
import IdentityVerificationScreen from '../verification/identity';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads a whole screen through real hooks; it can take longer
// than the default five seconds on a cold run.
jest.setTimeout(30000);

const IN_PART = 'Part of your verification was approved';
const MISSING = 'The back of your residence card is missing.';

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
});

afterEach(() => {
  mock.restore();
  useAuthStore.setState({ status: 'unknown', isAuthenticated: false, user: null });
});

/** Draws a screen for a member who sent one check, of this type, and had this answer. */
function renderAfter(type: VerificationType, status: VerificationStatus, Screen: React.ComponentType) {
  const inPart = status === 'PartiallyApproved';
  const check = {
    verificationId: '01a05770-33f2-7600-8000-0000000000e2',
    type,
    status,
    submittedAt: '2026-12-18T10:00:00Z',
    rejectionReasonCode: inPart ? 'ADDITIONAL_DOCS_NEEDED' : null,
    rejectionReasonDetails: inPart ? MISSING : null,
  };
  mock
    .onGet('/trust/verifications')
    .reply(200, { data: { items: [check], totalCount: 1, page: 1, pageSize: 20 } });
  mock.onAny().reply(404, {});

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

it.each([
  ['Diaspora', DiasporaVerificationWizard, 'Step 1 of 5'],
  ['Country', CountryVerificationScreen, 'Target Country'],
  ['Identity', IdentityVerificationScreen, 'Start verification'],
] as const)('%s: offers the form again, with what the reviewer still needs above it', async (type, Screen, form) => {
  renderAfter(type, 'PartiallyApproved', Screen);

  expect(await screen.findByText(IN_PART)).toBeTruthy();
  expect(screen.getByText(MISSING)).toBeTruthy();
  expect(screen.getByText(form)).toBeTruthy();
});

it.each([
  ['Diaspora', DiasporaVerificationWizard, 'You are verified'],
  ['Country', CountryVerificationScreen, 'Your residency is verified'],
  ['Identity', IdentityVerificationScreen, 'Your identity is verified'],
] as const)('%s: a whole approval says so', async (type, Screen, words) => {
  renderAfter(type, 'Approved', Screen);

  expect(await screen.findByText(words)).toBeTruthy();
  expect(screen.queryByText(IN_PART)).toBeNull();
});

/** The Trust Centre's row opens this form in every state. A second check is refused after the uploads. */
it('Identity: a check that is being reviewed is shown, and not an empty form', async () => {
  renderAfter('Identity', 'UnderReview', IdentityVerificationScreen);

  expect(await screen.findByText('Your identity is being reviewed')).toBeTruthy();
  expect(screen.queryByText('Start verification')).toBeNull();
});

it.each([
  ['PartiallyApproved', 'Action needed'],
  ['Approved', 'Approved'],
] as const)('the Trust Centre reads %s as "%s"', async (status, words) => {
  renderAfter('Diaspora', status, TrustCenterScreen);

  expect(await screen.findByRole('button', { name: `Diaspora verification: ${words}` })).toBeTruthy();
  expect(screen.queryByText('Identity verification')).toBeNull();
});

/** The notice about a check opens the Trust Centre, which offers no identity check to anybody. */
it('the Trust Centre takes whoever sent an identity check back to its form', async () => {
  renderAfter('Identity', 'PartiallyApproved', TrustCenterScreen);

  fireEvent.press(await screen.findByRole('button', { name: 'Identity verification: Action needed' }));

  expect(router.push).toHaveBeenCalledWith('/verification/identity');
});
