/**
 * After a member has appealed: where the appeal stands, and the app that opens up once it is upheld — 24 Dec 2026.
 *
 * The page drew six steps that are not steps. And a member read "Your appeal was upheld" in an app that stayed shut: it
 * listened for a change of their access only while a check was being reviewed.
 *
 * On the real router, under the real root layout and with the real socket client, because what goes wrong is between
 * them. Only the network is stubbed, the server's end of the socket included, and what it holds changes as it would.
 */
// Before the router's test library, whose own stand-in for it lacks what a toast is drawn with.
import 'react-native-reanimated';
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { AppState, Text, type AppStateStatus } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { FeatureGate } from '@/components/FeatureGate';
import { authTransport } from '@/lib/api/auth-api';
import { apiClient } from '@/lib/transport/apiClient';
import { buildAuthenticationResult } from '@/mocks/auth-session';
import { __setSessionForTests, useAuthStore } from '@/store/auth';
import type { AppealStatus, AppealType, WireAppeal } from '@/types/trust';
import { ME, refusal } from './support/community-life';

// `jest.setup.js` stubs the router for every suite. Where the member ends up is half the subject.
jest.unmock('expo-router');

/** The server's end of the member's socket. */
const mockHub = {
  state: 'Disconnected',
  /** What the app listens for, by the server's name for it. */
  listeners: {} as Record<string, (payload: object) => void>,
  lose: () => {},
  restore: () => {},
};
jest.mock('@microsoft/signalr', () => {
  const connection = {
    on: (event: string, listener: (payload: object) => void) => {
      mockHub.listeners[event] = listener;
    },
    onreconnecting: (listener: () => void) => {
      mockHub.lose = listener;
    },
    onreconnected: (listener: () => void) => {
      mockHub.restore = listener;
    },
    onclose: () => {},
    start: async () => {
      mockHub.state = 'Connected';
    },
    stop: async () => {
      mockHub.state = 'Disconnected';
    },
    invoke: async () => true,
    get state() {
      return mockHub.state;
    },
  };
  const builder = {
    withUrl: () => builder,
    withAutomaticReconnect: () => builder,
    configureLogging: () => builder,
    build: () => connection,
  };
  return {
    HubConnectionBuilder: function HubConnectionBuilder() {
      return builder;
    },
    HubConnectionState: {
      Connected: 'Connected',
      Connecting: 'Connecting',
      Reconnecting: 'Reconnecting',
      Disconnected: 'Disconnected',
    },
    LogLevel: { Warning: 3, Error: 4 },
  };
});

jest.mock('../../../global.css', () => ({}));
jest.mock('@/mocks', () => ({ initMocks: jest.fn() }));
jest.mock('@/components/explore/TourProvider', () => ({
  TourProvider: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/components/StartupLocationPrompt', () => ({ StartupLocationPrompt: () => null }));
jest.mock('@/components/StartupNotificationPrompt', () => ({ StartupNotificationPrompt: () => null }));
jest.mock('@/hooks/presence', () => ({ PresenceReporter: () => null }));
jest.mock('@/lib/location/relocation-hint', () => ({ recordSighting: jest.fn() }));
jest.mock('@/lib/integrations/providers/push', () => ({ setForegroundPresentation: jest.fn() }));
jest.mock('@/lib/integrations/push-lifecycle', () => ({
  registerPushToken: jest.fn(() => Promise.resolve()),
  deactivatePushToken: jest.fn(() => Promise.resolve()),
  pushProvider: () => ({ onNotificationTapped: () => () => undefined }),
}));
jest.mock('@/lib/integrations/notification-time-zone', () => ({
  syncNotificationTimeZone: jest.fn(() => Promise.resolve('unchanged')),
}));
jest.mock('@/lib/api/telemetry-api', () => ({ startTelemetryDelivery: jest.fn(() => () => undefined) }));
jest.mock('@/store/location', () => ({
  useLocationStore: { getState: () => ({ syncPermissionStatus: jest.fn(), adoptCountry: jest.fn() }) },
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null, setStatusBarStyle: jest.fn() }));

/* eslint-disable import/first */
import AuthLayout from '../(auth)/_layout';
import WelcomeScreen from '../(auth)/index';
import LoginScreen from '../(auth)/login';
import RootLayout from '../_layout';
import AccessGatewayScreen from '../access-gateway';
import AppealsScreen from '../profile/appeals';
/* eslint-enable import/first */

jest.setTimeout(120_000);

const APPEALS = '/profile/appeals';
const GATEWAY = '/access-gateway';
const REASON = 'The number can be read when the photo is opened in full.';
const EXPLANATION = 'The number is readable after all.';
/** What the server writes into every appeal before anybody has looked at it. */
const STOCK = 'Our governance team is reviewing your appeal request.';

/** A page of the app that only an open account sees. */
const Home = () => (
  <FeatureGate featureName="Home">
    <Text>What the community shares</Text>
  </FeatureGate>
);
const HOME = 'What the community shares';
const SHUT = /Community access is available after/;

const app = {
  _layout: RootLayout,
  '(auth)/_layout': AuthLayout,
  '(auth)/index': WelcomeScreen,
  '(auth)/login': LoginScreen,
  '(tabs)/index': Home,
  // Where the gateway sends somebody it does not know yet, as it does when the app starts on it.
  '(tabs)/discover': () => <Text>Discover</Text>,
  'access-gateway': AccessGatewayScreen,
  'profile/appeals': AppealsScreen,
};

const appeal = (status: AppealStatus, over: Partial<WireAppeal> = {}): WireAppeal => {
  const isAnswered = status === 'Approved' || status === 'Rejected';
  return {
    appealId: `the ${status} appeal`,
    type: 'Verification',
    targetId: 'the check',
    reason: REASON,
    status,
    explanation: isAnswered ? EXPLANATION : status === 'Withdrawn' ? 'Withdrawn by the member.' : STOCK,
    isCorrectionRequest: false,
    evidenceCount: 0,
    createdAt: '2025-12-21T09:00:00Z',
    resolvedAt: isAnswered || status === 'Withdrawn' ? '2025-12-23T09:00:00Z' : null,
    ...over,
  };
};

let api: MockAdapter;
let auth: MockAdapter;
let consoleError: jest.SpyInstance;
/** Whoever is told when the app goes away and comes back. */
let watchers: Set<(state: AppStateStatus) => void>;

/** What the server holds: the account, in its own words, the one refresh token it still takes, and the appeals. */
let account: string;
let refreshToken: string | null;
let appeals: WireAppeal[];
let issued = 0;
/** What the answer about the account waits for, once the server has decided what it says. */
let answerArrives: Promise<void>;

const session = () => {
  refreshToken = `refresh token ${(issued += 1)}`;
  return buildAuthenticationResult({ userId: ME, accessState: account, refreshToken });
};

/** The app closed: what comes next has only the phone's storage to go by. */
function closeTheApp() {
  __setSessionForTests(null);
  useAuthStore.setState({ status: 'unknown', isAuthenticated: false, user: null, signOutReason: null });
}

beforeEach(async () => {
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  watchers = new Set();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((event, listener) => {
    if (event === 'change') watchers.add(listener);
    return { remove: () => watchers.delete(listener) };
  });

  appeals = [];
  answerArrives = Promise.resolve();
  api = new MockAdapter(apiClient);
  api.onGet('/trust/appeals').reply(() => {
    if (!useAuthStore.getState().isAuthenticated) return [401, {}];
    return [200, { data: { items: appeals, totalCount: appeals.length, page: 1, pageSize: 20 } }];
  });
  auth = new MockAdapter(authTransport);
  // As the server does it: a refresh token is taken once, and none of a session that has ended.
  auth.onPost('/auth/refresh').reply(async ({ data }) => {
    const isTaken = (JSON.parse(data) as { refreshToken: string }).refreshToken === refreshToken;
    const answer: [status: number, body: object] = isTaken
      ? [200, { data: session() }]
      : [401, refusal('Identity.Session.RefreshTokenReuseDetected', 'This refresh token has already been used.')];
    await answerArrives;
    return answer;
  });
  auth.onPost('/auth/login').reply(() => [200, { data: session() }]);

  closeTheApp();
  await AsyncStorage.clear();
});

afterEach(() => {
  api.restore();
  auth.restore();
  consoleError.mockRestore();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

/** Lets time pass, which only these tests do: `renderRouter` stops the clock. */
async function settle() {
  for (let passed = 0; passed < 2400; passed += 400) {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(400);
    });
  }
}

/**
 * Opens the app of somebody who signed in the last time it was open.
 *
 * @param state what the phone was last told about the account. The server may know better by now (`nowIs`).
 */
async function start(state: string, at: string, { held = [] as WireAppeal[], nowIs = state } = {}) {
  account = state;
  await act(async () => useAuthStore.getState().adoptSession(session()));
  closeTheApp();
  account = nowIs;
  appeals = held;
  // Whatever these tests say nothing about has no answer worth drawing.
  api.onAny().reply(404, {});
  await renderRouter(app, { initialUrl: at });
  await settle();
}

const go = async (move: () => unknown) => {
  await act(async () => move());
  await settle();
};
const press = (name: string) => go(() => fireEvent.press(screen.getByRole('button', { name })));

/** How often the app has asked for its access. */
const asked = () => auth.history.post.filter(({ url }) => url === '/auth/refresh').length;

/** The server says on the socket that the account has changed, and not into what. */
const sayAccessChanged = () =>
  go(() =>
    mockHub.listeners.ResourceChanged({
      resourceType: 'account',
      resourceId: ME,
      changeKind: 'access.changed',
      reason: null,
      occurredAt: '2026-12-23T09:00:01Z',
    })
  );

/** And that the appeal has been answered. */
const sayAnswered = (title: string) =>
  go(() =>
    mockHub.listeners.NotificationReceived({
      id: 'the notice',
      title,
      body: `The reviewer's explanation: ${EXPLANATION}`,
      categoryKey: 'moderation',
      priority: 'Critical',
      createdAt: '2026-12-23T09:00:02Z',
      targetRoute: APPEALS,
      imageMediaId: null,
    })
  );
const sayUpheld = () => sayAnswered('Your appeal was upheld');

const comeBack = () =>
  go(() => {
    [...watchers].forEach((tell) => tell('background'));
    [...watchers].forEach((tell) => tell('active'));
  });

const loseSignal = () =>
  go(() => {
    mockHub.state = 'Reconnecting';
    mockHub.lose();
  });
const findSignal = () =>
  go(() => {
    mockHub.state = 'Connected';
    mockHub.restore();
  });

describe('a member who has appealed', () => {
  // Signed out while the app is still drawn. That empties it of what this test read, and closes its socket.
  afterEach(() => go(() => useAuthStore.getState().signOut()));

  describe('an appeal says in words where it stands', () => {
    it.each<[AppealStatus, string, string]>([
      ['Pending', 'Waiting', 'It is waiting for a reviewer.'],
      ['UnderReview', 'Being looked at', 'A reviewer is looking at it.'],
      ['Escalated', 'Senior review', 'It was passed to a senior reviewer, and has not been decided yet.'],
      ['Withdrawn', 'Withdrawn', 'You withdrew it.'],
    ])('%s', async (status, word, sentence) => {
      await start('LimitedAccess', APPEALS, { held: [appeal(status)] });

      expect(screen.getByText('Verification appeal')).toBeTruthy();
      expect(screen.getByText(word)).toBeTruthy();
      expect(screen.getByText(sentence)).toBeTruthy();
      expect(screen.getByText(REASON)).toBeTruthy();
      // Nobody has explained anything, whatever the server fills in.
      expect(screen.queryByText(/our governance team|by the member/i)).toBeNull();
    });

    it.each<[AppealStatus, string, string]>([
      ['Approved', 'Upheld', 'Your appeal was upheld'],
      ['Rejected', 'Not upheld', 'Your appeal was not upheld'],
    ])('%s, with the explanation of the reviewer', async (status, word, answer) => {
      await start('LimitedAccess', APPEALS, { held: [appeal(status)] });

      expect(screen.getByText(word)).toBeTruthy();
      expect(screen.getByLabelText(`${answer}. ${EXPLANATION}`)).toBeTruthy();
    });

    it('gives the days on which it was filed and answered, or withdrawn', async () => {
      await start('LimitedAccess', APPEALS, {
        held: [
          appeal('Pending', { evidenceCount: 2 }),
          appeal('Rejected', { isCorrectionRequest: true }),
          appeal('Withdrawn'),
        ],
      });

      expect(screen.getByText('Filed on 21 Dec 2025 · 2 evidence items')).toBeTruthy();
      expect(screen.getByText('Filed on 21 Dec 2025 · Answered on 23 Dec 2025 · Correction request')).toBeTruthy();
      expect(screen.getByText('Filed on 21 Dec 2025 · Withdrawn on 23 Dec 2025')).toBeTruthy();
    });

    it.each<[AppealType, string]>([
      ['Content', 'Content appeal'],
      ['Suspension', 'Suspension appeal'],
      ['Publishing', 'Publishing appeal'],
      ['RewardHold', 'Points hold appeal'],
      ['Money', 'Wallet or refund appeal'],
    ])('%s is named in words too', async (type, name) => {
      await start('LimitedAccess', APPEALS, { held: [appeal('Pending', { type })] });

      expect(screen.getByText(name)).toBeTruthy();
    });

    it('and does not hide one whose kind, status or explanation this app does not know', async () => {
      await start('LimitedAccess', APPEALS, {
        held: [
          appeal('Expired' as AppealStatus, { type: 'Fundraiser' as AppealType, resolvedAt: '2025-12-23T09:00:00Z' }),
          appeal('Rejected', { explanation: null }),
        ],
      });

      expect(screen.getByText('Appeal')).toBeTruthy();
      expect(screen.getByText('Expired')).toBeTruthy();
      expect(screen.getByText('Filed on 21 Dec 2025 · Expired on 23 Dec 2025')).toBeTruthy();
      expect(screen.getByText('No reason was recorded.')).toBeTruthy();
    });
  });

  describe('an appeal that is upheld opens the app up', () => {
    it('for a refused member who is reading about it', async () => {
      await start('LimitedAccess', '/', { held: [appeal('Pending')] });
      expect(screen.getByText(SHUT)).toBeTruthy();
      await go(() => router.push(APPEALS));
      expect(screen.getByText(REASON)).toBeTruthy();

      account = 'Verified';
      appeals = [appeal('Approved')];
      await sayAccessChanged();
      await sayUpheld();

      // They read the answer where they are, and the rest of the app is open.
      expect(screen).toHavePathname(APPEALS);
      expect(screen.getByText(EXPLANATION)).toBeTruthy();
      await press('Go back');
      expect(screen.getByText(HOME)).toBeTruthy();
      expect(asked()).toBe(1);
    });

    it('for a refused member who is somewhere else', async () => {
      await start('LimitedAccess', '/');
      expect(screen.getByText(SHUT)).toBeTruthy();

      account = 'Verified';
      await sayAccessChanged();

      expect(screen.getByText(HOME)).toBeTruthy();
    });

    it('for a suspended member, who is taken out of the suspension screen', async () => {
      await start('Suspended', GATEWAY);
      expect(screen.getByText('Account suspended')).toBeTruthy();

      account = 'Verified';
      await sayAccessChanged();

      expect(screen.getByText(HOME)).toBeTruthy();
      expect(screen.queryByText('Account suspended')).toBeNull();
    });

    it('for a suspended member who opened the answer, and keeps it until they go back', async () => {
      await start('Suspended', GATEWAY, { held: [appeal('Pending', { type: 'Suspension', targetId: ME })] });

      // The answer comes first, and the end of the suspension after it.
      appeals = [appeal('Approved', { type: 'Suspension', targetId: ME })];
      await sayUpheld();
      await press('Your appeal was upheld');
      expect(screen).toHavePathname(APPEALS);
      account = 'Verified';
      await sayAccessChanged();

      expect(useAuthStore.getState().user?.accountState).toBe('DiasporaVerified');
      expect(screen).toHavePathname(APPEALS);
      expect(screen.getByText(EXPLANATION)).toBeTruthy();
      await press('Go back');
      expect(screen.getByText(HOME)).toBeTruthy();
    });

    it('for a member whom the server could not reach, when they open the answer', async () => {
      await start('LimitedAccess', APPEALS, { held: [appeal('Approved')], nowIs: 'Verified' });

      expect(useAuthStore.getState().user?.accountState).toBe('DiasporaVerified');
      expect(asked()).toBe(1);
    });

    it('and asks once about one that opens nothing', async () => {
      await start('LimitedAccess', APPEALS, { held: [appeal('Approved')] });
      await settle();

      expect(asked()).toBe(1);
    });
  });

  describe('the suspension page, which is all that a suspended member has,', () => {
    const START = 'Appeal this suspension';
    const against = (status: AppealStatus) => appeal(status, { type: 'Suspension', targetId: ME });

    it('says how their appeal ended, and takes another after a refusal', async () => {
      await start('Suspended', GATEWAY, { held: [against('Pending')] });
      expect(screen.getByText('Waiting')).toBeTruthy();
      expect(screen.queryByRole('button', { name: START })).toBeNull();

      appeals = [against('Rejected')];
      await sayAnswered('Your appeal was not upheld');

      expect(screen).toHavePathname(GATEWAY);
      expect(screen.getByText('Not upheld')).toBeTruthy();
      expect(screen.getByLabelText(`Your appeal was not upheld. ${EXPLANATION}`)).toBeTruthy();
      expect(screen.getByRole('button', { name: START })).toBeEnabled();
    });

    /** Choosing a photo leaves the app, and on return it reads the member's appeals again. */
    it('keeps an appeal that is half written when they come back to it', async () => {
      const written = () => screen.getByLabelText('Why it is a mistake').props.value;
      api.onGet('/trust/appeals').reply(503, {});
      await start('Suspended', GATEWAY);
      expect(screen.getByText('We could not check whether you have appealed already')).toBeTruthy();
      await press(START);
      fireEvent.changeText(screen.getByLabelText('Why it is a mistake'), REASON);

      let arrive = () => {};
      const answer = new Promise<void>((resolve) => (arrive = resolve));
      const asksAgain = jest.fn(async () => {
        await answer;
        return [503, {}] as [number, object];
      });
      api.onGet('/trust/appeals').reply(asksAgain);
      await comeBack();
      expect(asksAgain).toHaveBeenCalledTimes(1);
      expect(written()).toBe(REASON);

      await go(() => arrive());
      expect(written()).toBe(REASON);
      expect(screen.getByRole('button', { name: 'Send appeal' })).toBeEnabled();
    });
  });

  describe('asking costs a new pair of tokens, so', () => {
    it.each([
      ['LimitedAccess', SHUT],
      ['Verified', HOME],
    ])('returning to the app and finding a signal ask nothing: %s', async (state, sees) => {
      await start(state, '/');
      expect(screen.getByText(sees)).toBeTruthy();

      await comeBack();
      await loseSignal();
      await findSignal();

      expect(asked()).toBe(0);
    });

    it('a suspended member, who waits for somebody to decide, asks at both', async () => {
      await start('Suspended', GATEWAY);
      const before = asked();

      await comeBack();
      expect(asked()).toBe(before + 1);
      await loseSignal();
      account = 'Verified';
      await findSignal();

      expect(asked()).toBe(before + 2);
      expect(screen.getByText(HOME)).toBeTruthy();
    });

    it('a change that comes while an older answer is on its way is asked about after it', async () => {
      await start('VerificationUnderReview', GATEWAY);
      const before = asked();
      let arrive = () => {};
      answerArrives = new Promise((resolve) => {
        arrive = resolve;
      });
      await comeBack();

      account = 'Verified';
      await sayAccessChanged();
      await go(() => arrive());

      expect(asked()).toBe(before + 2);
      expect(screen.getByText(HOME)).toBeTruthy();
    });
  });

  it('a member who is suspended while the app is open is told why they have to sign in', async () => {
    await start('Verified', '/');
    expect(screen.getByText(HOME)).toBeTruthy();

    account = 'Suspended';
    refreshToken = null;
    await sayAccessChanged();

    expect(screen).toHavePathname('/login');
    expect(screen.getByText('Your account has changed')).toBeTruthy();

    // And signing in does show them what it is.
    fireEvent.changeText(screen.getByTestId('email-input'), 'ama@example.com');
    fireEvent.changeText(screen.getByTestId('password-input'), 'Correct-Horse-Battery-7');
    await press('Sign in');
    expect(screen.getByText('Account suspended')).toBeTruthy();
    expect(useAuthStore.getState().signOutReason).toBeNull();
  });
});
