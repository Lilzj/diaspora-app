/**
 * An invitation link, from the tap to the organisation's page — 22 Dec 2026.
 *
 * The app forgot it when nobody was signed in. The root layout sends a signed-out person to sign in,
 * and a signed-in one on to the tabs; the sign-in screen, the code screen and the access gateway
 * each send them somewhere too, one of them a second later. Whichever came last decided what they
 * saw, and none of them knew why they had come.
 *
 * So this runs all of those on the real router. The network is stubbed, and what else the app
 * starts beside them.
 */
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { authTransport } from '@/lib/api/auth-api';
import { apiClient } from '@/lib/transport/apiClient';
import { buildAuthenticationResult } from '@/mocks/auth-session';
import { __setSessionForTests, useAuthStore } from '@/store/auth';
import { useKeptInvitation } from '@/store/kept-invitation';
import { ORG_ID, membership, refusal } from './support/community-life';

// `jest.setup.js` stubs the router for every suite. Where people end up is the subject here.
jest.unmock('expo-router');

jest.mock('../../../global.css', () => ({}));
jest.mock('@/mocks', () => ({ initMocks: jest.fn() }));
jest.mock('@/components/explore/TourProvider', () => ({
  TourProvider: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/components/StartupLocationPrompt', () => ({ StartupLocationPrompt: () => null }));
jest.mock('@/components/VerificationDecisionNotice', () => ({ VerificationDecisionNotice: () => null }));
jest.mock('@/components/StartupNotificationPrompt', () => ({ StartupNotificationPrompt: () => null }));
jest.mock('@/components/RealtimeAlerts', () => ({ RealtimeAlerts: () => null }));
jest.mock('@/hooks/presence', () => ({ PresenceReporter: () => null }));
jest.mock('@/lib/location/relocation-hint', () => ({ recordSighting: jest.fn() }));
jest.mock('@/lib/integrations/push-lifecycle', () => ({
  registerPushToken: jest.fn(() => Promise.resolve()),
  deactivatePushToken: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/lib/integrations/notification-time-zone', () => ({
  syncNotificationTimeZone: jest.fn(() => Promise.resolve('unchanged')),
}));
jest.mock('@/lib/api/telemetry-api', () => ({ startTelemetryDelivery: jest.fn(() => () => undefined) }));
// The router's test library replaces the stub of Reanimated that a toast is drawn with.
const mockShowToast = jest.fn();
jest.mock('@/providers/notification-provider', () => ({
  NotificationProvider: ({ children }: { children: unknown }) => children,
  useNotification: () => ({ showToast: mockShowToast }),
}));
jest.mock('@/store/location', () => ({
  useLocationStore: { getState: () => ({ syncPermissionStatus: jest.fn(), adoptCountry: jest.fn() }) },
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null, setStatusBarStyle: jest.fn() }));

/* eslint-disable import/first */
import { redirectSystemPath } from '../+native-intent';
import AuthLayout from '../(auth)/_layout';
import LoginScreen from '../(auth)/login';
import OtpScreen from '../(auth)/otp';
import RegisterScreen from '../(auth)/register';
import WelcomeScreen from '../(auth)/index';
import RootLayout from '../_layout';
import AccessGatewayScreen from '../access-gateway';
import InvitationScreen from '../community-life/invitation';
/* eslint-enable import/first */

jest.setTimeout(120_000);

const CODE = '0123456789abcdef0123456789abcdef';
/** As Expo Router passes on a verified https link: its own scheme, without the host. */
const LINK = `diaspora://open/community-life/invitation?code=${CODE}`;
const OPEN = '/community-life/invitation-links/open';
const PAGE = 'The page of the organisation';
const WAITING = 'You have an invitation';

const app = {
  _layout: RootLayout,
  '(auth)/_layout': AuthLayout,
  '(auth)/index': WelcomeScreen,
  '(auth)/login': LoginScreen,
  '(auth)/register': RegisterScreen,
  '(auth)/otp': OtpScreen,
  '(tabs)/index': () => <Text>Home</Text>,
  '(tabs)/discover': () => <Text>Discover</Text>,
  'access-gateway': AccessGatewayScreen,
  wallet: () => <Text>Wallet</Text>,
  'community-life/invitation': InvitationScreen,
  'community-life/org/[id]': () => <Text>{PAGE}</Text>,
};

const INVITED = membership({ status: 'Invited', joinedAt: null });

let mock: MockAdapter;
let auth: MockAdapter;
let consoleError: jest.SpyInstance;

/** The app closed: what comes next has only the phone's storage to go by. */
function closeTheApp() {
  __setSessionForTests(null);
  useAuthStore.setState({ status: 'unknown', isAuthenticated: false, user: null, signOutReason: null });
  useKeptInvitation.setState({ invitation: null });
}

beforeEach(async () => {
  mock = new MockAdapter(apiClient);
  auth = new MockAdapter(authTransport);
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  closeTheApp();
  await AsyncStorage.clear();
});

afterEach(async () => {
  await act(async () => useAuthStore.getState().signOut());
  mock.restore();
  auth.restore();
  consoleError.mockRestore();
  jest.useRealTimers();
});

/** Whatever these tests say nothing about has no answer worth drawing. */
const answer = (status: number, body: unknown) => {
  mock.onPost(OPEN).reply(status, body);
  mock.onAny().reply(404, {});
};

/** Starts the app: from its icon, or from a link the phone hands it. */
async function start(link?: string) {
  const initialUrl = link ? redirectSystemPath({ path: link, initial: true }) : '/';
  await renderRouter(app, { initialUrl: initialUrl! });
  await settle();
}

/**
 * Lets time pass, which only these tests do: `renderRouter` stops the clock. Long enough for
 * everything that moves somebody on, the code screen's own second included.
 */
async function settle() {
  for (let passed = 0; passed < 4800; passed += 400) {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(400);
    });
  }
}

/** A link tapped while the app is open. */
async function tap(link: string) {
  let answered: string | null = '';
  await act(async () => {
    answered = redirectSystemPath({ path: link, initial: false });
  });
  await settle();
  return answered;
}

const session = (accessState: string) => ({
  data: buildAuthenticationResult({ userId: 'the-newcomer', accessState, destination: 'ExploreLimited' }),
});

/** Somebody who signed in the last time the app was open. */
async function alreadySignedIn(accessState = 'Verified') {
  await useAuthStore.getState().adoptSession(session(accessState).data);
  closeTheApp();
}

async function signIn(accessState = 'Verified') {
  auth.onPost('/auth/login').reply(200, session(accessState));
  fireEvent.changeText(screen.getByTestId('email-input'), 'newcomer@diaspora.test');
  fireEvent.changeText(screen.getByTestId('password-input'), 'fixture-password');
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
  });
  await settle();
}

const opened = () => mock.history.post.filter(({ url }) => url === OPEN).map(({ data }) => JSON.parse(data));

describe('tapped by somebody who is not signed in', () => {
  it('is waiting on the welcome page, and opens once they have signed in', async () => {
    answer(200, { data: INVITED });
    await start(LINK);

    expect(screen.getByText(WAITING)).toBeTruthy();
    expect(opened()).toEqual([]);

    await act(async () => router.push('/(auth)/login'));
    expect(screen.getAllByText(WAITING).length).toBeGreaterThan(0);
    await signIn();

    expect(screen.getByText(PAGE)).toBeTruthy();
    expect(screen).toHavePathname(`/community-life/org/${ORG_ID}`);
    expect(opened()).toEqual([{ code: CODE }]);
    expect(useKeptInvitation.getState().invitation).toBeNull();
  });

  // The gateway is where the sign-in screen sends somebody who is not verified yet, and it sends
  // them on to Discover.
  it('opens for somebody Diaspora has not verified yet', async () => {
    answer(200, { data: INVITED });
    await start(LINK);
    await act(async () => router.push('/(auth)/login'));

    await signIn('LimitedAccess');

    expect(screen).toHavePathname(`/community-life/org/${ORG_ID}`);
  });

  it('opens for a newcomer once their code is right, and stays there', async () => {
    answer(200, { data: INVITED });
    auth.onPost('/auth/verify-phone').reply(200, session('LimitedAccess'));
    await start(LINK);
    await act(async () => router.push('/(auth)/register'));
    expect(screen.getAllByText(WAITING).length).toBeGreaterThan(0);

    await act(async () => router.push({ pathname: '/(auth)/otp', params: { phone: '+23057001122' } }));
    await act(async () => {
      fireEvent.changeText(screen.getAllByLabelText(/digit/i)[0], '246810');
    });
    await settle();

    expect(screen).toHavePathname(`/community-life/org/${ORG_ID}`);
    expect(opened()).toEqual([{ code: CODE }]);
  });

  it('is still there when they closed the app on the way', async () => {
    answer(200, { data: INVITED });
    redirectSystemPath({ path: LINK, initial: true });
    closeTheApp();

    await start();
    expect(screen.getByText(WAITING)).toBeTruthy();
    await act(async () => router.push('/(auth)/login'));
    await signIn();

    expect(screen).toHavePathname(`/community-life/org/${ORG_ID}`);
  });
});

describe('tapped by a member', () => {
  it('opens when it starts the app', async () => {
    answer(200, { data: INVITED });
    await alreadySignedIn();

    await start(LINK);

    expect(screen).toHavePathname(`/community-life/org/${ORG_ID}`);
    expect(opened()).toEqual([{ code: CODE }]);
  });

  it('opens over what they were doing, and Back goes there', async () => {
    answer(200, { data: INVITED });
    await alreadySignedIn();
    await start();
    await act(async () => router.push('/wallet'));

    // Null: the running app is left where it is, and the code is in no address.
    expect(await tap(LINK)).toBeNull();
    expect(screen).toHavePathname(`/community-life/org/${ORG_ID}`);

    await act(async () => router.back());
    expect(screen).toHavePathname('/wallet');
  });

  it('says that they are in, when they had asked to join already', async () => {
    answer(200, { data: membership({ status: 'Active' }) });
    await alreadySignedIn();
    await start();

    await tap(LINK);

    expect(mockShowToast).toHaveBeenCalledWith({ type: 'success', title: 'You are a member' });
    expect(screen).toHavePathname(`/community-life/org/${ORG_ID}`);
  });

  it('waits for somebody whose account is being checked', async () => {
    answer(200, { data: INVITED });
    await alreadySignedIn('VerificationUnderReview');

    await start(LINK);

    expect(screen).toHavePathname('/access-gateway');
    expect(opened()).toEqual([]);
    expect(useKeptInvitation.getState().invitation?.code).toBe(CODE);

    await act(async () => useAuthStore.getState().setAccountState('DiasporaVerified'));
    await settle();

    expect(screen).toHavePathname(`/community-life/org/${ORG_ID}`);
  });
});

describe('when it does not open', () => {
  const USED = 'That invitation has already been used. Ask for a new one.';

  it('says why, and does not ask again', async () => {
    answer(409, refusal('community-life.invitation.used', USED));
    await alreadySignedIn();
    await start(LINK);

    expect(screen.getByText('This invitation cannot be used')).toBeTruthy();
    expect(screen.getByText(USED)).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
    expect(useKeptInvitation.getState().invitation).toBeNull();
    expect(opened()).toHaveLength(1);
  });

  it('opens the next link that is tapped, on the same screen', async () => {
    mock.onPost(OPEN, { code: CODE }).reply(409, refusal('community-life.invitation.used', USED));
    mock.onPost(OPEN, { code: 'another' }).reply(200, { data: INVITED });
    mock.onAny().reply(404, {});
    await alreadySignedIn();
    await start(LINK);
    expect(screen.getByText(USED)).toBeTruthy();

    await tap('https://diaspora-api.fly.dev/open/community-life/invitation?code=another');

    expect(screen).toHavePathname(`/community-life/org/${ORG_ID}`);
  });

  it('keeps it when nobody answered, and opens it on "Try again"', async () => {
    mock.onPost(OPEN).networkErrorOnce();
    mock.onPost(OPEN).reply(200, { data: INVITED });
    mock.onAny().reply(404, {});
    await alreadySignedIn();
    await start(LINK);

    expect(screen.getByText('We could not open your invitation')).toBeTruthy();
    expect(useKeptInvitation.getState().invitation?.code).toBe(CODE);

    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await settle();

    expect(screen).toHavePathname(`/community-life/org/${ORG_ID}`);
  });

  it('opens it after they sign in again, when the session had ended', async () => {
    mock.onPost(OPEN).replyOnce(401, {});
    mock.onPost(OPEN).reply(200, { data: INVITED });
    mock.onAny().reply(404, {});
    auth.onPost('/auth/refresh').reply(401, { code: 'Identity.Session.Invalid', detail: 'Sign in again.' });
    await alreadySignedIn();
    await start(LINK);

    expect(screen).toHavePathname('/login');
    expect(screen.getByText(WAITING)).toBeTruthy();

    await signIn();

    expect(screen).toHavePathname(`/community-life/org/${ORG_ID}`);
  });

  it('asks for the whole link when it was cut short', async () => {
    answer(200, { data: INVITED });
    await alreadySignedIn();
    await start();

    await act(async () => router.push('/community-life/invitation'));
    await settle();

    expect(screen.getByText('We could not find that invitation')).toBeTruthy();
    expect(screen.getByText('Open the whole link you were sent.')).toBeTruthy();
    expect(opened()).toEqual([]);
  });
});
