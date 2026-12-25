/**
 * Where the two sign-in screens send somebody — 25 Dec 2026.
 *
 * Beside the access state the server names a `destination`, and one that began with a slash used to be
 * followed. If the app had no screen there, both screens counted on `router.replace` to throw. It never
 * does: it opens the page for an address with no screen, so the member would have signed in to that.
 *
 * So both screens, that page and the router are the real ones. The root layout is left out: it moves a
 * signed-in member off the sign-in pages too, and in a test its answer comes last and hides the screen's.
 */
// First, to keep the stand-in `jest.setup.js` has for it. The router's test helper would put an
// empty module there, and no toast can be drawn with that.
import 'react-native-reanimated';
import type { QueryClient } from '@tanstack/react-query';
import MockAdapter from 'axios-mock-adapter';
import React from 'react';
import { Text } from 'react-native';
import { Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { authTransport } from '@/lib/api/auth-api';
import { apiClient } from '@/lib/transport/apiClient';
import { buildAuthenticationResult } from '@/mocks/auth-session';
import { __setSessionForTests } from '@/store/auth';
import { newClient, resetSession, Surroundings } from './support/community-life';
import LoginScreen from '../(auth)/login';
import OtpScreen from '../(auth)/otp';
import * as notFoundPage from '../+not-found';

jest.unmock('expo-router');

jest.mock('@/lib/integrations/push-lifecycle', () => ({
  registerPushToken: jest.fn(async () => undefined),
  deactivatePushToken: jest.fn(async () => undefined),
}));

// The first render draws a whole screen through real hooks.
jest.setTimeout(60000);

/** An address this app has no screen for. A server newer than the app could name one. */
const NO_SCREEN = '/knowledge/GB';

let queries: QueryClient;

const routes = {
  _layout: () => (
    <Surroundings queries={queries}>
      <Stack screenOptions={{ headerShown: false }} />
    </Surroundings>
  ),
  '(auth)/login': LoginScreen,
  '(auth)/otp': OtpScreen,
  '(tabs)/index': () => <Text>Home</Text>,
  'access-gateway': () => <Text>Access gateway</Text>,
  '+not-found': notFoundPage,
};

let mock: MockAdapter;
let auth: MockAdapter;
let consoleError: jest.SpyInstance;

beforeEach(() => {
  // The theme is read after the first render, outside `act`. Nothing here depends on it.
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  __setSessionForTests(null);
  resetSession();
  queries = newClient();
  mock = new MockAdapter(apiClient);
  mock.onAny().reply(404, {});
  auth = new MockAdapter(authTransport);
});

afterEach(() => {
  mock.restore();
  auth.restore();
  consoleError.mockRestore();
  __setSessionForTests(null);
  resetSession();
  jest.useRealTimers();
});

/** Lets what was started finish. The code screen shows that it worked for a second before it moves on. */
const settle = () =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(3000);
  });

async function withAPassword() {
  fireEvent.changeText(screen.getByTestId('email-input'), 'member@diaspora.test');
  fireEvent.changeText(screen.getByTestId('password-input'), 'fixture-password');
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
  });
}

async function withACode() {
  await act(async () => {
    fireEvent.changeText(screen.getAllByLabelText(/digit/i)[0], '246810');
  });
}

describe.each([
  { how: 'with a password', at: '/login', route: '/auth/login', signIn: withAPassword },
  { how: 'with a code', at: '/otp?phone=%2B23057001122', route: '/auth/verify-phone', signIn: withACode },
])('signing in $how', ({ at, route, signIn }) => {
  it.each([
    ['Verified', 'FullApplication', 'Home'],
    ['Verified', NO_SCREEN, 'Home'],
    ['LimitedAccess', 'ExploreLimited', 'Access gateway'],
    ['LimitedAccess', NO_SCREEN, 'Access gateway'],
  ])('%s, and the server names %s: opens %s', async (accessState, destination, landing) => {
    auth.onPost(route).reply(200, { data: buildAuthenticationResult({ accessState, destination }) });
    await renderRouter(routes, { initialUrl: at });
    await settle();

    await signIn();
    await settle();

    expect(screen.queryByText('This page is not available')).toBeNull();
    expect(screen.getByText(landing)).toBeTruthy();
  });
});
