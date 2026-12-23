/**
 * A reviewer who asks for more waits for the member — 23 Dec 2026.
 *
 * Only the check says so: the account goes on reading "under review" the whole time. So the forms opened again
 * without a word about what was asked for. The Trust Centre, where the notice leads, said to check back soon. And
 * the access gateway, which holds such a member, said it would be over in a day or two, and gave no way to the form.
 *
 * Sending the form again is the answer. A form that a rule refuses is not taken, and the check goes on waiting, so
 * the refusal's own words have to reach the member: they read "check your connection" about a document that had run
 * out.
 *
 * The real hooks run against the real API client.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { Text } from 'react-native';
import { router } from 'expo-router';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { apiClient } from '@/lib/transport/apiClient';
import { saveDeviceDraft } from '@/lib/platform/device-drafts';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import type { AccountState, VerificationStatus, VerificationType } from '@/types/trust';
import AccessGatewayScreen from '../access-gateway';
import TrustCenterScreen from '../profile/trust-center';
import CountryVerificationScreen from '../verification/country';
import DiasporaVerificationWizard from '../verification/diaspora';
import IdentityVerificationScreen from '../verification/identity';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  useFocusEffect: jest.fn(),
  useLocalSearchParams: jest.fn(() => ({})),
  useSegments: jest.fn(() => []),
  Stack: { Screen: () => null },
  Link: () => null,
}));
// A date and a picture are chosen in the phone's own windows.
jest.mock('@/components/DatePickerInput', () => ({
  DatePickerInput: ({ onChangeDate }: { onChangeDate: (date: string) => void }) => mockPress('Choose a date', () => onChangeDate('2024-05-15')),
}));
jest.mock('@/components/ImagePickerInput', () => ({
  ImagePickerInput: ({ onChangeImage }: { onChangeImage: (mediaId: string) => void }) => mockPress('Add a picture', () => onChangeImage(mockPicture)),
}));

const mockPicture = '11111111-2222-4333-8444-555555555555';
function mockPress(label: string, onPress: () => void) {
  return <Text onPress={onPress}>{label}</Text>;
}

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The first render loads a whole screen through real hooks; it can take longer
// than the default five seconds on a cold run.
jest.setTimeout(30000);

/** The title on the server's own notice, so that the member knows it again. */
const ASKED = 'Your verification needs something more';
/** Everything these screens say to somebody who has only to wait. */
const WAIT = /under review|under compliance review|24-48|Check back soon/i;

/** Each check that a member sends from the app: its form, the first thing on it, its address, and what was asked. */
const CHECKS = [
  ['Diaspora', DiasporaVerificationWizard, 'Step 1 of 5', '/verification/diaspora', 'The photo page of your passport.'],
  ['Country', CountryVerificationScreen, 'Target Country', '/verification/country', 'A bill from the last three months.'],
  ['Identity', IdentityVerificationScreen, 'Start verification', '/verification/identity', 'The back of your card.'],
] as const;

let mock: MockAdapter;

beforeEach(() => {
  jest.clearAllMocks();
  mock = new MockAdapter(apiClient);
});

afterEach(() => {
  mock.restore();
  useAuthStore.setState({ status: 'unknown', isAuthenticated: false, user: null });
});

const checkOf = (type: VerificationType, status: VerificationStatus, asked: string | null = null) => ({
  verificationId: `the ${type} check`,
  type,
  status,
  submittedAt: '2026-12-18T10:00:00Z',
  rejectionReasonCode: asked === null ? null : 'ADDITIONAL_DOCS_NEEDED',
  rejectionReasonDetails: asked,
  documentCount: 1,
});

/** Draws a screen for a member in this account state, with these checks. */
function renderFor(
  Screen: React.ComponentType,
  checks: ReturnType<typeof checkOf>[],
  accountState: AccountState = 'VerificationUnderReview'
) {
  // `status` too: a first request finding it 'unknown' starts a restore, which
  // finds no stored session and signs the member out.
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: 'member-1', fullName: 'Ama Owusu', accountState, residenceCountry: 'GB' } as never,
  });
  // As the server does it: `type` narrows the list, so a screen that asks for one kind sees only that one.
  mock.onGet('/trust/verifications').reply((config) => {
    const type = (config.params as { type?: string } | undefined)?.type;
    const items = checks.filter((check) => !type || check.type === type);
    return [200, { data: { items, totalCount: items.length, page: 1, pageSize: 20 } }];
  });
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

it.each(CHECKS)('%s: the form opens, with what the reviewer asked for above it', async (type, Form, first, _, words) => {
  renderFor(Form, [checkOf(type, 'NeedMoreInfo', words)]);

  expect(await screen.findByText(ASKED)).toBeTruthy();
  expect(screen.getByText(words)).toBeTruthy();
  expect(screen.getByText(first)).toBeTruthy();
});

describe.each([
  ['the access gateway', AccessGatewayScreen],
  ['the Trust Centre', TrustCenterScreen],
] as const)('%s', (_, Screen) => {
  it.each(CHECKS)('%s: says what the reviewer asked for, and opens the form', async (type, _Form, _first, form, words) => {
    renderFor(Screen, [checkOf(type, 'NeedMoreInfo', words)]);

    expect(await screen.findByText(ASKED)).toBeTruthy();
    expect(screen.getByText(new RegExp(words))).toBeTruthy();
    // It is the member's turn. Nobody is checking anything, and coming back later changes nothing.
    expect(screen.queryByText(WAIT)).toBeNull();

    fireEvent.press(screen.getByRole('button', { name: 'Open the form' }));
    expect(router.push).toHaveBeenCalledWith(form);
  });

  it('gives each request its own words and its own form', async () => {
    renderFor(Screen, CHECKS.map(([type, , , , words]) => checkOf(type, 'NeedMoreInfo', words)));

    for (const [, , , , words] of CHECKS) expect(await screen.findByText(new RegExp(words))).toBeTruthy();

    screen.getAllByRole('button', { name: 'Open the form' }).forEach((button) => fireEvent.press(button));
    expect((router.push as jest.Mock).mock.calls).toEqual(CHECKS.map(([, , , form]) => [form]));
  });

  it.each(['VerificationUnderReview', 'DiasporaVerificationPending'] as const)(
    'goes on saying to wait while a reviewer has the check (%s)',
    async (accountState) => {
      renderFor(Screen, [checkOf('Diaspora', 'UnderReview'), checkOf('Country', 'Pending')], accountState);

      await waitFor(() => expect(mock.history.get.some((call) => call.url === '/trust/verifications')).toBe(true));
      expect((await screen.findAllByText(WAIT)).length).toBeGreaterThan(0);
      expect(screen.queryByText(ASKED)).toBeNull();
      expect(screen.queryByRole('button', { name: 'Open the form' })).toBeNull();
    }
  );
});

/** The notice about a request opens this page, whatever became of the account since. */
it.each(['DiasporaVerified', 'LimitedAccess', 'VerificationRejected'] as const)(
  'the Trust Centre shows a request to a member whose account reads %s',
  async (accountState) => {
    renderFor(TrustCenterScreen, [checkOf('Country', 'NeedMoreInfo', 'A bill from the last three months.')], accountState);

    expect(await screen.findByText(ASKED)).toBeTruthy();
    expect(screen.getByText(/A bill from the last three months\./)).toBeTruthy();
  }
);

/** Fills a form in and comes to its last button, by that button's name. */
const FILL_IN = {
  Diaspora: async () => {
    fireEvent.press(await screen.findByRole('button', { name: 'Restore' }));
    return 'Submit';
  },
  Country: async () => {
    fireEvent.changeText(await screen.findByLabelText('Target country, required'), 'United Kingdom');
    fireEvent.press(screen.getByText('United Kingdom'));
    fireEvent.press(screen.getByText('Choose a date'));
    fireEvent.press(screen.getByText('Add a picture'));
    return 'Submit for verification';
  },
  Identity: async () => {
    fireEvent.press(await screen.findByRole('button', { name: 'Start verification' }));
    fireEvent.press(screen.getByText('Passport'));
    fireEvent.press(screen.getByText('Add a picture'));
    fireEvent.press(screen.getByText('GB'));
    fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.press(screen.getByText('Add a picture'));
    return 'Submit for review';
  },
};

const SENT = {
  Diaspora: /have been submitted for safety compliance audit/,
  Country: /Your residency evidence for United Kingdom is with the compliance team/,
  Identity: /Your documents are being reviewed/,
};

it.each(CHECKS)('%s: a refused answer says why, and a good one is with the reviewers', async (type, Form, _first, _form, words) => {
  await saveDeviceDraft('verification', {
    nationality: 'MU',
    residenceCountry: 'GB',
    docType: 'Passport',
    issueCountry: 'MU',
    documentNumber: 'P-1',
    uploadedDocUri: mockPicture,
    selfieUri: mockPicture,
    step: 4,
  });
  const check = checkOf(type, 'NeedMoreInfo', words);
  const route = `/trust/verifications/${type.toLowerCase()}`;
  mock.onPost(route).replyOnce(400, { title: 'Bad Request', status: 400, detail: 'The document you submitted has expired.' });
  mock.onPost(route).replyOnce(() => {
    Object.assign(check, { status: 'Pending', rejectionReasonCode: null, rejectionReasonDetails: null });
    return [201, { data: check }];
  });
  renderFor(Form, [check]);

  const send = await FILL_IN[type]();
  fireEvent.press(screen.getByRole('button', { name: send }));
  expect((await screen.findAllByText('The document you submitted has expired.')).length).toBeGreaterThan(0);
  // The server answered. Neither the connection nor the moment had anything to do with it.
  expect(screen.queryByText(/connection|just now|Please try again/i)).toBeNull();

  fireEvent.press(screen.getByRole('button', { name: send }));
  expect(await screen.findByText(SENT[type])).toBeTruthy();
});
