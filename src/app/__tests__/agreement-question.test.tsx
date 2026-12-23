/**
 * A new version of the Terms or the Privacy Policy is asked about before a member goes on.
 *
 * On the real router and under the real root layout, because what can go wrong is between them: a
 * question that a link or a notification leaves behind, one that comes over the pages it offers
 * instead of agreeing, or one that keeps somebody out of the app when it is the server that fails.
 */
// Before the router's test library, whose own stand-in for it lacks what a loading text draws with.
import 'react-native-reanimated';
import MockAdapter from 'axios-mock-adapter';
import React, { useState } from 'react';
import { BackHandler, Text, TextInput } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { authTransport } from '@/lib/api/auth-api';
import { useConnectivityStore } from '@/lib/platform/connectivity';
import { apiClient } from '@/lib/transport/apiClient';
import { buildAuthenticationResult } from '@/mocks/auth-session';
import { __setSessionForTests, useAuthStore } from '@/store/auth';
import { PRIVACY, TERMS, agreedTo, agreementsServer, serveTexts, wordsOf } from './support/legal';

// `jest.setup.js` stubs the router for every suite. Which page the question is over is the subject.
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
jest.mock('@/providers/notification-provider', () => ({
  NotificationProvider: ({ children }: { children: unknown }) => children,
  useNotification: () => ({ showToast: jest.fn(), showAlert: jest.fn() }),
}));
jest.mock('@/store/location', () => ({
  useLocationStore: { getState: () => ({ syncPermissionStatus: jest.fn(), adoptCountry: jest.fn() }) },
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null, setStatusBarStyle: jest.fn() }));

// eslint-disable-next-line import/first
import RootLayout from '../_layout';

jest.setTimeout(120_000);

/** What is written here is on the phone and nowhere else. */
function Note() {
  const [note, setNote] = useState('');
  return <TextInput accessibilityLabel="Note" value={note} onChangeText={setNote} />;
}

const app = {
  _layout: RootLayout,
  '(auth)/index': () => <Text>Welcome</Text>,
  '(auth)/login': () => <Text>Sign in here</Text>,
  '(tabs)/index': () => <Text>Home</Text>,
  'access-gateway': () => <Text>Your account is being checked</Text>,
  wallet: () => <Text>Wallet</Text>,
  note: Note,
  'legal/terms': () => <Text>The Terms as a page</Text>,
  'settings/index': () => <Text>Settings</Text>,
  'settings/data-export': () => <Text>Your data</Text>,
  'settings/delete-account': () => <Text>Leaving Diaspora</Text>,
};

const QUESTION = 'Please read and agree';
const URL = '/privacy/agreements';

let mock: MockAdapter;
let auth: MockAdapter;
let consoleError: jest.SpyInstance;
// Somebody new for each test. What the app has read is kept until it closes, and here it never does.
let member = '';
let members = 0;

/** The app closed: what comes next has only the phone's storage to go by. */
function closeTheApp() {
  __setSessionForTests(null);
  useAuthStore.setState({ status: 'unknown', isAuthenticated: false, user: null, signOutReason: null });
}

beforeEach(async () => {
  member = `member-${(members += 1)}`;
  mock = new MockAdapter(apiClient);
  auth = new MockAdapter(authTransport);
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  serveTexts(mock, [TERMS, PRIVACY]);
  closeTheApp();
  await AsyncStorage.clear();
});

afterEach(async () => {
  await act(async () => useAuthStore.getState().signOut());
  mock.restore();
  auth.restore();
  consoleError.mockRestore();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

/** `renderRouter` stops the clock. Long enough for a failed read to be tried again and given up. */
async function settle() {
  for (let passed = 0; passed < 4800; passed += 400) {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(400);
    });
  }
}

const signIn = async (accessState = 'Verified') => {
  await act(async () =>
    useAuthStore.getState().adoptSession(buildAuthenticationResult({ userId: member, accessState }))
  );
};

/** Starts the app for somebody who signed in the last time it was open. */
async function start(at = '/', accessState?: string) {
  await signIn(accessState);
  closeTheApp();
  // Anything these tests say nothing about has no answer worth drawing.
  mock.onAny().reply(404, {});
  await renderRouter(app, { initialUrl: at });
  await settle();
}

async function press(name: string | RegExp) {
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name }));
  });
  await settle();
}

const go = async (move: () => void) => {
  await act(async () => move());
  await settle();
};

const isAsked = () => screen.queryByRole('header', { name: QUESTION }) !== null;

/**
 * Whether Android keeps screen readers away from it. The test library is content with
 * `accessibilityViewIsModal` on the question, which only iOS knows.
 */
function isHiddenOnAndroid(words: string): boolean {
  let element: ReturnType<typeof screen.getByText> | null = screen.getByText(words, { includeHiddenElements: true });
  while (element && element.props['aria-hidden'] !== true) element = element.parent;
  return element !== null;
}

describe('a member with a new version to agree to', () => {
  it('is asked when the app starts, over the page they came to', async () => {
    agreementsServer(mock, { waiting: [TERMS] });

    await start('/wallet');

    expect(isAsked()).toBe(true);
    expect(screen.getByText(/There is a new version of our Terms of Service\./)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Terms of Service. Version of 20 December 2026' })).toBeTruthy();
    // What they came for is still open underneath, and no screen reader is sent there.
    expect(screen.queryByText('Wallet')).toBeNull();
    expect(isHiddenOnAndroid('Wallet')).toBe(true);
  });

  it('is asked when they sign in', async () => {
    agreementsServer(mock, { waiting: [TERMS] });
    mock.onAny().reply(404, {});
    await renderRouter(app, { initialUrl: '/' });
    await settle();
    expect(isAsked()).toBe(false);

    await signIn();
    await settle();

    expect(isAsked()).toBe(true);
  });

  it('reads the very version they are asked about', async () => {
    // The list of texts may be minutes old on the phone, so it is not what the question goes by.
    const old = { ...TERMS, version: '2026-10-07', appliesFrom: '2026-10-07' };
    mock.resetHandlers();
    serveTexts(mock, [old, PRIVACY], [TERMS]);
    agreementsServer(mock, { waiting: [TERMS] });
    await start();

    await press(/^Terms of Service/);
    expect(screen.getByText(wordsOf(TERMS))).toBeTruthy();

    await press('Close');
    expect(screen.queryByText(wordsOf(TERMS))).toBeNull();
    expect(isAsked()).toBe(true);
    expect(agreedTo(mock)).toEqual([]);
  });

  it('agrees to everything that waits with one press, and goes on', async () => {
    agreementsServer(mock, { waiting: [TERMS, PRIVACY] });
    await start('/wallet');
    expect(screen.getByText(/new versions of our Terms of Service and our Privacy Policy\./)).toBeTruthy();

    await press('I agree');

    expect(agreedTo(mock)).toEqual([
      { document: 'terms', version: TERMS.version },
      { document: 'privacy', version: PRIVACY.version },
    ]);
    expect(isAsked()).toBe(false);
    expect(isHiddenOnAndroid('Wallet')).toBe(false);
    expect(screen).toHavePathname('/wallet');
  });

  it('is asked when the server can be reached again, and loses nothing of what they were writing', async () => {
    const server = agreementsServer(mock, { waiting: [TERMS] });
    server.goAway();
    await start('/note');
    fireEvent.changeText(screen.getByLabelText('Note'), 'Half a sentence');
    expect(isAsked()).toBe(false);

    server.comeBack();
    await go(() => useConnectivityStore.getState().recordSuccess());
    expect(isAsked()).toBe(true);

    await press('I agree');
    expect(screen.getByLabelText('Note')).toHaveProp('value', 'Half a sentence');
  });

  it('is asked wherever a link takes them', async () => {
    agreementsServer(mock, { waiting: [TERMS] });
    await start();

    await go(() => router.push('/wallet'));

    expect(isAsked()).toBe(true);
  });
});

describe('without agreeing', () => {
  it.each([
    ['Download my data', '/settings/data-export', 'Your data'],
    ['Delete my account', '/settings/delete-account', 'Leaving Diaspora'],
  ])('%s opens, and the question is back when they leave it', async (name, path, page) => {
    agreementsServer(mock, { waiting: [TERMS] });
    await start();

    await press(name);
    expect(screen).toHavePathname(path);
    expect(screen.getByText(page)).toBeTruthy();
    expect(isAsked()).toBe(false);

    // On to another page from there, and back to where they were.
    await go(() => router.push('/settings'));
    expect(isAsked()).toBe(true);
    await go(() => router.back());
    expect(isAsked()).toBe(false);
    await go(() => router.back());
    expect(isAsked()).toBe(true);
  });

  it('logs out', async () => {
    agreementsServer(mock, { waiting: [TERMS] });
    await start();

    await press('Log out');

    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(screen.getByText('Sign in here')).toBeTruthy();
    expect(isAsked()).toBe(false);
  });

  it('leaves the app with Back, and moves nothing underneath', async () => {
    type Listener = Parameters<typeof BackHandler.addEventListener>[1];
    const listeners: Listener[] = [];
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, listener) => {
      listeners.push(listener);
      return { remove: jest.fn() };
    });
    const exitApp = jest.spyOn(BackHandler, 'exitApp').mockImplementation(() => undefined);
    agreementsServer(mock, { waiting: [TERMS] });
    await start('/wallet');

    // The latest to listen is asked first, and `true` means that nobody else is.
    expect(listeners.at(-1)!({} as Parameters<Listener>[0])).toBe(true);
    expect(exitApp).toHaveBeenCalledTimes(1);
  });

  it('the texts themselves stay open as pages', async () => {
    agreementsServer(mock, { waiting: [TERMS] });

    await start('/legal/terms');

    expect(screen.getByText('The Terms as a page')).toBeTruthy();
    expect(isAsked()).toBe(false);
  });
});

describe('nobody is asked', () => {
  it('when nothing waits', async () => {
    agreementsServer(mock, {});
    await start();
    expect(screen.getByText('Home')).toBeTruthy();
    expect(isAsked()).toBe(false);
  });

  it.each([
    ['does not answer', () => mock.onGet(URL).networkError()],
    ['fails', () => mock.onGet(URL).reply(500, {})],
    ['is older than the question', () => mock.onGet(URL).reply(404, {})],
  ])('when the server %s', async (_, answer) => {
    answer();
    await start();
    expect(screen.getByText('Home')).toBeTruthy();
    expect(isAsked()).toBe(false);
  });

  it('while their account is being checked, on whatever page, but once they are let in', async () => {
    agreementsServer(mock, { waiting: [TERMS] });
    await start('/', 'VerificationUnderReview');
    expect(screen.getByText('Your account is being checked')).toBeTruthy();
    expect(isAsked()).toBe(false);

    // The gateway leads to others: what is missing, an appeal.
    await go(() => router.push('/settings'));
    expect(screen.getByText('Settings')).toBeTruthy();
    expect(isAsked()).toBe(false);

    await go(() => useAuthStore.getState().setAccountState('DiasporaVerified'));
    expect(isAsked()).toBe(true);
  });
});

describe('when the answer cannot be saved', () => {
  const FAILED = 'Your answer could not be saved';

  it('says so, and takes it the next time they press', async () => {
    const server = agreementsServer(mock, { waiting: [TERMS] });
    await start();
    server.breakFor('terms');

    await press('I agree');
    expect(screen.getByText(FAILED)).toBeTruthy();
    expect(isAsked()).toBe(true);

    server.breakFor();
    await press('I agree');
    expect(isAsked()).toBe(false);
  });

  it('lets them carry on, and asks again when they next sign in', async () => {
    const server = agreementsServer(mock, { waiting: [TERMS] });
    await start('/wallet');
    expect(screen.queryByRole('button', { name: 'Carry on for now' })).toBeNull();
    server.breakFor('terms');

    await press('I agree');
    await press('Carry on for now');
    expect(isAsked()).toBe(false);
    expect(screen.getByText('Wallet')).toBeTruthy();
    await go(() => router.push('/settings'));
    expect(isAsked()).toBe(false);

    await go(() => void useAuthStore.getState().signOut());
    await signIn();
    await settle();
    expect(isAsked()).toBe(true);
  });

  it('does not ask again about what was saved', async () => {
    const server = agreementsServer(mock, { waiting: [TERMS, PRIVACY] });
    await start();
    server.breakFor('privacy');

    await press('I agree');

    expect(screen.getByText(FAILED)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Terms of Service/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^Privacy Policy/ })).toBeTruthy();
  });
});

describe('a text replaced while they were reading', () => {
  const NEWER = { ...TERMS, version: '2026-12-23', appliesFrom: '2026-12-23' };

  it('is not agreed to: they are told which it is, shown the new one, and asked about that', async () => {
    const server = agreementsServer(mock, { waiting: [TERMS, PRIVACY] });
    await start();
    server.publish(NEWER);

    await press('I agree');
    expect(screen.getByText('There is a newer version of our Terms of Service')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Terms of Service. Version of 23 December 2026' })).toBeTruthy();

    await press('I agree');
    expect(isAsked()).toBe(false);
    // The first was refused.
    expect(agreedTo(mock)).toEqual([
      { document: 'terms', version: TERMS.version },
      { document: 'terms', version: NEWER.version },
      { document: 'privacy', version: PRIVACY.version },
    ]);
  });
});

it('asks the next member on the same phone for themselves', async () => {
  agreementsServer(mock, { waiting: [TERMS] });
  await start();
  await press('I agree');
  expect(isAsked()).toBe(false);
  await go(() => void useAuthStore.getState().signOut());

  agreementsServer(mock, { waiting: [PRIVACY] });
  member = 'somebody-else';
  await signIn();
  await settle();

  expect(isAsked()).toBe(true);
  expect(screen.getByRole('button', { name: /^Privacy Policy/ })).toBeTruthy();
});
