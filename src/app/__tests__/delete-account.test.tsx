/**
 * Deleting an account takes a wait (backend #136, 21 Dec 2026).
 *
 * Asking no longer erases the account. It is hidden and signed out everywhere at
 * once, and erased when the wait ends unless the member signs in first. Until
 * this change the screen said "This cannot be undone" before the request and
 * "Your account is gone" after it, and with the wait both were untrue. Some
 * accounts cannot ask at all yet — money to take out, a group others belong to —
 * and the server lists each one in words.
 *
 * These go through the real privacy calls against a mocked transport, so the
 * server's answers are read by the same code a device runs.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ThemeProvider } from '@/design-system';
import { apiClient } from '@/lib/transport/apiClient';
import { authTransport } from '@/lib/api/auth-api';
import type {
  AccountDeletionBlocker,
  AccountDeletionPreview,
  AccountDeletionSchedule,
} from '@/lib/api/privacy-api';
import { buildAuthenticationResult } from '@/mocks/auth-session';
import { __setSessionForTests, useAuthStore } from '@/store/auth';
import DeleteAccountScreen from '../settings/delete-account';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

/** A fixture, never a real credential. */
const PASSWORD = 'a test password';

// Next year, so the house style always draws the year ("20 Jan 2027") whenever this runs.
const YEAR = new Date().getFullYear() + 1;
const WOULD_BE_DELETED_ON = `${YEAR}-01-20T10:00:00.000Z`;
const SCHEDULED_FOR = `${YEAR}-01-21T10:00:00.000Z`;

const WALLET: AccountDeletionBlocker = {
  module: 'Financial',
  kind: 'WalletBalance',
  description: 'Your GBP wallet holds 25.00 GBP. Withdraw or spend it first.',
  subjectId: '0b9c4a1e-5f3d-4c2a-9e8b-1d2c3b4a5f6e',
  subjectName: null,
  amount: 25,
  currency: 'GBP',
};

const COMMUNITY: AccountDeletionBlocker = {
  module: 'CommunityProgramme',
  kind: 'OwnsCommunityWithMembers',
  description:
    'You own Lagos Diaspora UK, and other members belong to it. Hand it over to one of its moderators or administrators first.',
  subjectId: '7a6b5c4d-3e2f-4a1b-8c9d-0e1f2a3b4c5d',
  subjectName: 'Lagos Diaspora UK',
  amount: null,
  currency: null,
};

/** `AccountDeletionPreview`, as `GET /privacy/deletion/preview` answers it. */
function preview(overrides: Partial<AccountDeletionPreview> = {}): AccountDeletionPreview {
  return {
    userId: 'member-1',
    completedAt: null,
    isPreview: true,
    results: [{ module: 'Identity', dataSet: 'Sessions', outcome: 'Deleted', recordsAffected: 2, reason: null }],
    modulesWithoutErasureProvider: [],
    failures: [],
    isComplete: true,
    canRequest: true,
    waitDays: 30,
    wouldBeDeletedOn: WOULD_BE_DELETED_ON,
    blockers: [],
    ...overrides,
  };
}

/** `AccountDeletionSchedule`, as `POST /privacy/deletion` answers it. */
const SCHEDULE: AccountDeletionSchedule = {
  requestedAt: `${YEAR - 1}-12-22T10:00:00.000Z`,
  scheduledFor: SCHEDULED_FOR,
  waitDays: 30,
  message: `Your account will be deleted on 21 Jan ${YEAR}. Sign in before then to cancel.`,
  results: [],
  failures: [],
};

function problem(status: number, code: string, detail: string, extra: Record<string, unknown> = {}) {
  return { type: `https://diaspora.app/errors/${code.toLowerCase()}`, title: 'Refused', status, detail, code, ...extra };
}

const envelope = <T,>(data: T) => ({ data, meta: { requestId: 'r', correlationId: 'c', timestamp: 'now' } });

let api: MockAdapter;
let auth: MockAdapter;
const realSignOut = useAuthStore.getState().signOut;
const signOut = jest.fn(async () => undefined);

beforeEach(() => {
  api = new MockAdapter(apiClient);
  auth = new MockAdapter(authTransport);
  signOut.mockClear();
  (router.replace as jest.Mock).mockClear();
  // Signed in, so a request does not first try to restore a session from storage.
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    user: { userId: 'member-1', fullName: 'A member', role: 'Member', accountState: 'FullCommunityAccess', isPhoneVerified: true },
    signOut,
  } as never);
});

afterEach(() => {
  api.restore();
  auth.restore();
  __setSessionForTests(null);
  useAuthStore.setState({ signOut: realSignOut });
});

function renderScreen() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <DeleteAccountScreen />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const deleteButton = () => screen.getByRole('button', { name: 'Delete my account' });
const deletionsSent = () => api.history.post.filter((request) => request.url === '/privacy/deletion');

/** Opens the screen on a preview, and waits for the form it draws once the preview is read. */
async function openWith(answer: AccountDeletionPreview) {
  api.onGet('/privacy/deletion/preview').reply(200, envelope(answer));
  renderScreen();
  await screen.findByLabelText('Your password');
}

function fillIn() {
  fireEvent.changeText(screen.getByLabelText('Your password'), PASSWORD);
  fireEvent.changeText(screen.getByLabelText('Type DELETE to confirm'), 'delete');
}

async function pressDelete() {
  await act(async () => {
    fireEvent.press(deleteButton());
  });
}

describe('reading what it would do', () => {
  it('waits longer than for one screen’s data, because every part of the platform is read', async () => {
    await openWith(preview());

    const ordinary = apiClient.defaults.timeout ?? 0;
    expect(ordinary).toBeGreaterThan(0);
    expect(api.history.get[0].timeout).toBeGreaterThan(ordinary);
  });

  it('offers to try again when no answer came, because there is no form without one', async () => {
    api.onGet('/privacy/deletion/preview').timeoutOnce();
    renderScreen();

    const tryAgain = await screen.findByRole('button', { name: 'Try again' });
    expect(screen.getByText(/^We could not work out what deleting your account would do/)).toBeTruthy();
    expect(screen.queryByLabelText('Your password')).toBeNull();

    api.onGet('/privacy/deletion/preview').reply(200, envelope(preview()));
    await act(async () => {
      fireEvent.press(tryAgain);
    });

    expect(await screen.findByLabelText('Your password')).toBeTruthy();
    expect(screen.queryByText(/^We could not work out/)).toBeNull();
  });
});

describe('before the request', () => {
  it('lists what must be settled first, and keeps the button off with the reason beside it', async () => {
    await openWith(preview({ canRequest: false, blockers: [WALLET, COMMUNITY] }));

    expect(screen.getByText('Settle these first')).toBeTruthy();
    expect(screen.getByText(WALLET.description)).toBeTruthy();
    expect(screen.getByText(COMMUNITY.description)).toBeTruthy();
    // Where each is settled, in the member's words rather than the module's name.
    expect(screen.getByText('Wallet and payments')).toBeTruthy();

    fillIn();

    expect(deleteButton().props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByText('You can delete your account once the things listed above are settled.')).toBeTruthy();

    await pressDelete();
    expect(deletionsSent()).toHaveLength(0);
  });

  it('says what happens and when: hidden at once, deleted for good on the date, kept by signing in', async () => {
    await openWith(preview());

    expect(screen.getByText('You have 30 days to change your mind')).toBeTruthy();
    expect(
      screen.getByText(
        new RegExp(`It is deleted for good on 20 Jan ${YEAR}\\. Sign in before then and your account is kept\\.$`)
      )
    ).toBeTruthy();
    expect(screen.getByText(/hidden straight away, and every device is signed out of it/)).toBeTruthy();
    expect(screen.getByText('Any reward points and promotional credit you have are given up.')).toBeTruthy();
    // What each part would do is still shown.
    expect(screen.getByText('What is deleted')).toBeTruthy();
    expect(screen.getByLabelText('Sessions. 2')).toBeTruthy();

    expect(screen.queryByText(/cannot be undone/i)).toBeNull();
    expect(screen.queryByText('Settle these first')).toBeNull();
  });

  it('names what the form still needs until the button can be pressed', async () => {
    await openWith(preview());

    expect(screen.getByText('Still needed: your password and the word DELETE.')).toBeTruthy();
    expect(deleteButton().props.accessibilityState).toMatchObject({ disabled: true });

    fireEvent.changeText(screen.getByLabelText('Your password'), PASSWORD);
    expect(screen.getByText('Still needed: the word DELETE.')).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText('Type DELETE to confirm'), 'delete');
    expect(screen.queryByText(/Still needed/)).toBeNull();
    expect(deleteButton().props.accessibilityState).toMatchObject({ disabled: false });
  });

  it('reads the preview again when asked, so a settled blocker no longer holds the button', async () => {
    await openWith(preview({ canRequest: false, blockers: [WALLET] }));

    api.resetHandlers();
    api.onGet('/privacy/deletion/preview').reply(200, envelope(preview()));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Check again' }));
    });

    await waitFor(() => expect(screen.queryByText('Settle these first')).not.toBeOnTheScreen());
    fillIn();
    expect(deleteButton().props.accessibilityState).toMatchObject({ disabled: false });
  });
});

/**
 * Nearly every part of the platform answers now (22 Dec 2026), each with a line for every set it
 * knows. The screen drew a card for each, most of them "nothing held", and a reason only for what is
 * kept whole. So a member read that their messages stay, and not that it is for the people they
 * wrote to.
 */
describe('what would happen to each set of data', () => {
  const MESSAGES = 'The people you wrote to keep the conversation; your messages show you as a deleted member.';
  const SECURITY = 'Kept to answer whether the account was misused before it was closed.';

  const results: AccountDeletionPreview['results'] = [
    { module: 'Bookmarks', dataSet: 'saved items', outcome: 'NothingHeld', recordsAffected: 0, reason: null },
    { module: 'Conversations', dataSet: 'messages', outcome: 'Anonymized', recordsAffected: 1200, reason: MESSAGES },
    { module: 'Identity', dataSet: 'sessions', outcome: 'Deleted', recordsAffected: 2, reason: null },
    { module: 'Identity', dataSet: 'security events', outcome: 'Retained', recordsAffected: 7, reason: SECURITY },
  ];

  it('says what stays before what goes, with the reason wherever the server gives one', async () => {
    await openWith(preview({ results }));

    const headings = screen.getAllByRole('header').map((heading) => heading.props.children);
    const order = ['What is kept', 'Kept without your name', 'What is deleted'];
    expect(headings.filter((heading) => order.includes(heading))).toEqual(order);

    expect(screen.getByLabelText(`Security events. 7. ${SECURITY}`)).toBeTruthy();
    expect(screen.getByLabelText(`Messages. 1,200. ${MESSAGES}`)).toBeTruthy();
    expect(screen.getByLabelText('Sessions. 2')).toBeTruthy();
  });

  it('does not list what the member has none of', async () => {
    await openWith(preview({ results }));

    expect(screen.queryByText(/saved items/i)).toBeNull();
    expect(screen.queryByText(/nothing held/i)).toBeNull();
  });

  it('names a part it could not check, so a short list is not taken for the whole of it, and checks again', async () => {
    await openWith(preview({ results, failures: ['Jobs'] }));

    expect(screen.getByText('What we could not check')).toBeTruthy();
    expect(screen.getByText(/What you have in Jobs is not listed here/)).toBeTruthy();

    api.resetHandlers();
    api.onGet('/privacy/deletion/preview').reply(200, envelope(preview({ results })));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Check again' }));
    });

    await waitFor(() => expect(screen.queryByText('What we could not check')).not.toBeOnTheScreen());
  });
});

describe('after the request', () => {
  it('shows the date it will be deleted on, never that it is gone, and Done signs out', async () => {
    await openWith(preview());
    api.onPost('/privacy/deletion').reply(200, envelope(SCHEDULE));

    fillIn();
    await pressDelete();

    expect(deletionsSent().map((request) => JSON.parse(request.data))).toEqual([
      { currentPassword: PASSWORD, confirmation: 'DELETE' },
    ]);

    expect(await screen.findByText('Deletion requested')).toBeTruthy();
    // The schedule's date, not the preview's estimate.
    expect(screen.getByText(`Your account will be deleted on 21 Jan ${YEAR}.`)).toBeTruthy();
    expect(screen.getByText('Sign in before then if you change your mind.')).toBeTruthy();

    expect(screen.queryByText(/is gone|has been deleted|account deleted/i)).toBeNull();
    // No receipt: nothing was erased.
    expect(screen.queryByText('What is deleted')).toBeNull();
    // Signing out is Done's, never the request's.
    expect(signOut).not.toHaveBeenCalled();

    fireEvent.press(screen.getByRole('button', { name: 'Done' }));

    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
  });
});

describe('when the request is refused', () => {
  it('lists the blockers a 409 returns, the way the preview lists them', async () => {
    await openWith(preview());
    api
      .onPost('/privacy/deletion')
      .reply(
        409,
        problem(
          409,
          'Identity.Account.DeletionBlocked',
          'Some things have to be settled before this account can be deleted.',
          { blockers: [WALLET] }
        )
      );

    fillIn();
    await pressDelete();

    expect(await screen.findByText('Settle these first')).toBeTruthy();
    expect(screen.getByText(WALLET.description)).toBeTruthy();
    expect(deleteButton().props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByText('You can delete your account once the things listed above are settled.')).toBeTruthy();
  });

  it('says how long to wait after a 429, from its Retry-After', async () => {
    await openWith(preview());
    api
      .onPost('/privacy/deletion')
      .reply(
        429,
        problem(429, 'Identity.Account.DeletionAttemptsExceeded', 'Too many attempts. Please wait before trying again.'),
        { 'retry-after': '720' }
      );

    fillIn();
    await pressDelete();

    expect(
      await screen.findByText('Too many attempts. Try again in 12 minutes. Your account has not been changed.')
    ).toBeTruthy();
  });

  it('says the password is wrong after a 401', async () => {
    await openWith(preview());
    api
      .onPost('/privacy/deletion')
      .reply(401, problem(401, 'Identity.User.InvalidCredentials', 'Those sign-in details are not right.'));

    fillIn();
    await pressDelete();

    expect(await screen.findByText('That password is not right. Your account has not been changed.')).toBeTruthy();
  });

  it('sends a wrong password once, rather than again with a refreshed token', async () => {
    // The transport retries a 401 after refreshing the token. Here that sent the
    // password twice and spent two of the five attempts the server allows.
    __setSessionForTests({
      accessToken: 'first',
      refreshToken: 'refresh-first',
      accessTokenExpiresAt: Date.now() + 60 * 60 * 1000,
      refreshTokenExpiresAt: Date.now() + 24 * 60 * 60 * 1000,
      sessionId: 'session-1',
      userId: 'member-1',
    });
    auth.onPost('/auth/refresh').reply(200, envelope(buildAuthenticationResult({ accessToken: 'second' })));
    await openWith(preview());
    api
      .onPost('/privacy/deletion')
      .reply(401, problem(401, 'Identity.User.InvalidCredentials', 'Those sign-in details are not right.'));

    fillIn();
    await pressDelete();

    expect(await screen.findByText('That password is not right. Your account has not been changed.')).toBeTruthy();
    expect(deletionsSent()).toHaveLength(1);
    expect(auth.history.post.filter((request) => request.url === '/auth/refresh')).toHaveLength(0);
  });

  it('lets the transport renew a refused session, then asks once more', async () => {
    __setSessionForTests({
      accessToken: 'first',
      refreshToken: 'refresh-first',
      accessTokenExpiresAt: Date.now() + 60 * 60 * 1000,
      refreshTokenExpiresAt: Date.now() + 24 * 60 * 60 * 1000,
      sessionId: 'session-1',
      userId: 'member-1',
    });
    auth.onPost('/auth/refresh').reply(200, envelope(buildAuthenticationResult({ accessToken: 'second' })));
    await openWith(preview());
    const sessionRefused = problem(401, 'Platform.Auth.Unauthorized', 'Authentication is required to access this resource.');
    api
      .onPost('/privacy/deletion')
      .replyOnce(401, sessionRefused)
      .onPost('/privacy/deletion')
      .replyOnce(401, sessionRefused)
      .onPost('/privacy/deletion')
      .replyOnce(200, envelope(SCHEDULE));

    fillIn();
    await pressDelete();

    expect(await screen.findByText(`Your account will be deleted on 21 Jan ${YEAR}.`)).toBeTruthy();
    expect(auth.history.post.filter((request) => request.url === '/auth/refresh')).toHaveLength(1);
    const sent = deletionsSent();
    expect(sent).toHaveLength(3);
    expect(sent[sent.length - 1].headers?.Authorization).toBe('Bearer second');
  });

  it('does not say nothing changed when no answer arrived', async () => {
    await openWith(preview());
    api.onPost('/privacy/deletion').networkError();

    fillIn();
    await pressDelete();

    expect(
      await screen.findByText('We could not tell whether your request reached Diaspora. Check your connection and try again.')
    ).toBeTruthy();
    expect(screen.queryByText(/has not been changed/)).toBeNull();
  });
});
