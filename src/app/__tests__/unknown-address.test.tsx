/**
 * An address the app has no screen for opens the app's own page, for anyone (22 Dec 2026).
 *
 * Until then it opened Expo Router's: "Unmatched Route", the raw address, and a link to a list of
 * every screen in the app. A member got there from an older notice in their inbox, from a link
 * outside the app, or with an app older than the server.
 *
 * Drawn by Expo Router itself, with everything that has a say in what such an address shows: every
 * route under `src/app`, the root layout and its redirects, the rewriting of incoming links, and
 * the configuration a build carries. A screen that is not the subject only says its name.
 */
import React from 'react';
import { Text } from 'react-native';
import Constants from 'expo-constants';
import { router, Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { APP_ROOT, filesUnder } from '@/lib/__tests__/support/screen-files';
import { followNotificationRoute } from '@/lib/platform/notification-routes';
import { useAuthStore, type User } from '@/store/auth';
import type { AccountState } from '@/types/trust';
import * as nativeIntent from '../+native-intent';
import * as notFoundPage from '../+not-found';
import * as rootLayout from '../_layout';

// `jest.setup.js` mocks expo-router for every suite. Here it is part of the subject.
jest.unmock('expo-router');

// What the root layout starts beside the screens. None of it decides which screen is shown.
jest.mock('../../../global.css', () => ({}));
jest.mock('@/mocks', () => ({ initMocks: jest.fn() }));
jest.mock('@/providers/app-provider', () => ({ AppProvider: ({ children }: { children: unknown }) => children }));
jest.mock('@/components/legal/AgreementGate', () => ({
  AgreementGate: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/components/explore/TourProvider', () => ({
  TourProvider: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/components/StartupLocationPrompt', () => ({ StartupLocationPrompt: () => null }));
jest.mock('@/components/VerificationDecisionNotice', () => ({ VerificationDecisionNotice: () => null }));
jest.mock('@/components/StartupNotificationPrompt', () => ({ StartupNotificationPrompt: () => null }));
jest.mock('@/components/RealtimeAlerts', () => ({ RealtimeAlerts: () => null }));
jest.mock('@/hooks/presence', () => ({ PresenceReporter: () => null }));
jest.mock('@/lib/location/relocation-hint', () => ({ recordSighting: jest.fn() }));
jest.mock('@/lib/integrations/push-lifecycle', () => ({ registerPushToken: jest.fn(() => Promise.resolve()) }));
jest.mock('@/lib/integrations/notification-time-zone', () => ({
  syncNotificationTimeZone: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/lib/api/telemetry-api', () => ({ startTelemetryDelivery: jest.fn(() => () => undefined) }));
jest.mock('@/store/location', () => ({
  useLocationStore: { getState: () => ({ syncPermissionStatus: jest.fn() }) },
}));

// The first render loads the app's root layout and works out its configuration.
jest.setTimeout(30000);

const TITLE = 'This page is not available';
const MESSAGE = 'The link may be out of date, or it may need a newer version of the app.';

/**
 * Addresses that reach the app and match no screen. One that is given a screen leaves this list.
 */
const WITHOUT_A_SCREEN = [
  // Older notices, still in members' inboxes.
  '/community-life/volunteer/applications/a1',
  '/knowledge/GB',
  // A link Android hands to the app, which the rewriting of incoming links does not know.
  '/payments/checkout/expired',
  // Expo Router's list of every screen, switched off in `app.json`.
  '/_sitemap',
];

/** The route a file is: its path under `src/app`, without the extension. */
const routeOf = (file: string) =>
  file
    .slice(APP_ROOT.length + 1)
    .replace(/\\/g, '/')
    .replace(/\.tsx?$/, '');

/** Stands in for a screen that is not the subject. */
function named(route: string) {
  const Named = () => <Text>{`screen:${route}`}</Text>;
  return Named;
}

const NestedLayout = () => <Stack screenOptions={{ headerShown: false }} />;

/** The app: its own routes, with the three files that decide where an address leads as they are. */
const ROUTES = {
  ...Object.fromEntries(
    filesUnder(APP_ROOT)
      .map(routeOf)
      .map((route) => [route, route.endsWith('/_layout') ? NestedLayout : named(route)])
  ),
  _layout: rootLayout,
  '+native-intent': nativeIntent,
  '+not-found': notFoundPage,
};

type Session = Partial<ReturnType<typeof useAuthStore.getState>>;

const SIGNED_OUT: Session = { status: 'unauthenticated', isAuthenticated: false, user: null };

const signedIn = (accountState: AccountState = 'DiasporaVerified'): Session => ({
  status: 'authenticated',
  isAuthenticated: true,
  user: { userId: 'member-1', accountState } as User,
});

/**
 * Opens the app at an address, as this person. As on a phone, the first frame is drawn before the
 * session is read, and the root layout moves nobody until it has been.
 */
async function openAt(address: string, session: Session) {
  useAuthStore.setState({
    status: 'unknown',
    isAuthenticated: false,
    user: null,
    isExploringLimited: false,
    restore: () => Promise.resolve(),
  });
  const app = await renderRouter(ROUTES, { initialUrl: address });
  await act(async () => useAuthStore.setState(session));
  return app;
}

const press = (label: string) => act(async () => fireEvent.press(screen.getByText(label)));

beforeAll(() => {
  // Worked out as a build does it (`expo-constants/scripts/getAppConfig.js`). Jest gives the app no
  // configuration, and Expo Router's list of screens is on without one.
  const { getConfig } = jest.requireActual<{
    getConfig(root: string, options: object): { exp: object };
  }>('expo/config');
  const { exp } = getConfig(process.cwd(), { isPublicConfig: true, skipSDKVersionRequirement: true });
  Constants.__rawManifest_TEST = exp;
});

it('is built without the list of every screen', () => {
  expect(Constants.expoConfig?.extra?.router).toMatchObject({ sitemap: false });
});

describe.each([
  ['signed in', signedIn()],
  ['signed out', SIGNED_OUT],
])('an address with no screen, %s', (_who, session) => {
  it.each(WITHOUT_A_SCREEN)('%s opens the page that says so', async (address) => {
    await openAt(address, session);

    expect(screen.getByText(TITLE)).toBeTruthy();
    expect(screen.getByText(MESSAGE)).toBeTruthy();

    const everythingDrawn = JSON.stringify(screen.toJSON());
    expect(everythingDrawn).not.toContain(address.slice(1));
    expect(everythingDrawn).not.toMatch(/unmatched route|could not be found|sitemap/i);
  });
});

describe('the ways off the page', () => {
  it('goes back to the inbox, where an older notice was opened', async () => {
    const app = await openAt('/notifications', signedIn());
    await act(async () => {
      followNotificationRoute('/community-life/volunteer/applications/a1');
    });
    expect(screen.getByText(TITLE)).toBeTruthy();

    await press('Go back');

    expect(screen.queryByText(TITLE)).toBeNull();
    expect(app.getPathname()).toBe('/notifications');
  });

  it('goes home, and leaves nothing to come back to', async () => {
    const app = await openAt('/', signedIn());
    await act(async () => router.push('/notifications'));
    await act(async () => router.push('/knowledge/GB'));

    await press('Go to the home screen');

    expect(app.getSegments()).toEqual(['(tabs)']);
    expect(router.canGoBack()).toBe(false);
  });

  it('offers no way back when it is the first thing opened', async () => {
    const app = await openAt('/knowledge/GB', signedIn());

    expect(screen.queryByText('Go back')).toBeNull();
    await press('Go to the home screen');

    expect(app.getSegments()).toEqual(['(tabs)']);
  });

  it('offers sign-in to a signed-out person, to whom home is not open', async () => {
    const app = await openAt('/knowledge/GB', SIGNED_OUT);

    expect(screen.queryByText('Go to the home screen')).toBeNull();
    await press('Sign in');

    expect(app.getSegments()).toEqual(['(auth)', 'login']);
  });

  it('takes a held member to the access gateway, which is their home', async () => {
    const app = await openAt('/access-gateway', signedIn('VerificationUnderReview'));
    await act(async () => router.push('/knowledge/GB'));

    await press('Go to the home screen');

    expect(app.getSegments()).toEqual(['access-gateway']);
    expect(router.canGoBack()).toBe(false);
  });

  it('takes a held member who chose to look round to the tabs', async () => {
    const app = await openAt('/knowledge/GB', { ...signedIn('VerificationUnderReview'), isExploringLimited: true });

    await press('Go to the home screen');

    expect(app.getSegments()).toEqual(['(tabs)']);
  });
});

it('still sends a signed-out person to sign in from a screen the app does have', async () => {
  const app = await openAt('/notifications', SIGNED_OUT);

  expect(app.getSegments()).toEqual(['(auth)', 'login']);
});
