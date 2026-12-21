/**
 * Signing in after wrong passwords — 8 Dec 2026.
 *
 * Like a phone's lock screen: each wrong password says how many tries are
 * left, and nothing else. The last one pauses signing in — the screen says for
 * how many minutes, and the button counts down, disabled, until the pause is
 * over.
 *
 * These go through the real sign-in call against a mocked transport, so the
 * server's answer is mapped by the same code a device runs, not by a stub of it.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ThemeProvider } from '@/design-system';
import { authTransport } from '@/lib/api/auth-api';
import { buildAuthenticationResult } from '@/mocks/auth-session';
import { NotificationProvider } from '@/providers/notification-provider';
import { __setSessionForTests, useAuthStore } from '@/store/auth';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
}));

// eslint-disable-next-line import/first
import LoginScreen from '../(auth)/login';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const EMAIL = 'member@diaspora.test';
/** A fixture, never a real credential. */
const PASSWORD = 'fixture-password';

const WRONG = { code: 'Identity.User.InvalidCredentials', detail: 'Those sign-in details are not right.' };
const PAUSED = { code: 'Identity.User.SignInPaused', detail: 'Too many attempts. Try again in 5 minutes.', retryAfter: 300 };

let auth: MockAdapter;

beforeEach(() => {
  auth = new MockAdapter(authTransport);
});

afterEach(() => {
  auth.restore();
  jest.useRealTimers();
});

function renderScreen() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <NotificationProvider>
          <LoginScreen />
        </NotificationProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

async function signIn() {
  fireEvent.changeText(screen.getByTestId('email-input'), EMAIL);
  fireEvent.changeText(screen.getByTestId('password-input'), PASSWORD);
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
  });
}

/** Timers and the clock are faked; the promise plumbing a request runs on is not. */
function fakeTheClock() {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
}

function tick(milliseconds: number) {
  act(() => {
    jest.advanceTimersByTime(milliseconds);
  });
}

function signInButton() {
  return screen.getByRole('button', { name: /^(Sign in|Try again in \d+:\d{2})$/ });
}

describe('wrong passwords count down', () => {
  it('says how many tries are left, and nothing else', async () => {
    auth.onPost('/auth/login').reply(401, { ...WRONG, attemptsRemaining: 4 });
    renderScreen();

    await signIn();

    await waitFor(() => expect(screen.getByText('You have 4 attempts left.')).toBeTruthy());
    expect(screen.queryByText('Those sign-in details are not right.')).toBeNull();
    expect(screen.queryByText('Check them and try again.')).toBeNull();
  });

  it('counts the last try in the singular', async () => {
    auth.onPost('/auth/login').reply(401, { ...WRONG, attemptsRemaining: 1 });
    renderScreen();

    await signIn();

    await waitFor(() => expect(screen.getByText('You have 1 attempt left.')).toBeTruthy());
  });
});

describe('a pause counts down on the button', () => {
  it('says the minutes, counts down the seconds, and gives the button back when it is over', async () => {
    fakeTheClock();
    auth.onPost('/auth/login').reply(429, PAUSED, { 'retry-after': '300' });
    renderScreen();

    await signIn();

    await waitFor(() => expect(screen.getByText('Too many attempts. Try again in 5 minutes.')).toBeTruthy());
    expect(signInButton().props.accessibilityLabel).toMatch(/^Try again in (5:00|4:59)$/);
    expect(signInButton().props.accessibilityState).toMatchObject({ disabled: true });

    tick(61_000);

    expect(screen.getByText('Too many attempts. Try again in 4 minutes.')).toBeTruthy();
    expect(signInButton().props.accessibilityLabel).toMatch(/^Try again in 3:5\d$/);

    tick(240_000);

    expect(screen.queryByTestId('sign-in-paused')).toBeNull();
    expect(signInButton().props.accessibilityLabel).toBe('Sign in');
    expect(signInButton().props.accessibilityState).toMatchObject({ disabled: false });
  });

  it('sends nothing while paused, from the button or the keyboard', async () => {
    fakeTheClock();
    auth.onPost('/auth/login').reply(429, PAUSED, { 'retry-after': '300' });
    renderScreen();

    await signIn();
    await waitFor(() => expect(screen.getByTestId('sign-in-paused')).toBeTruthy());

    fireEvent.press(signInButton());
    await act(async () => {
      fireEvent(screen.getByTestId('password-input'), 'submitEditing');
    });

    expect(auth.history.post.filter((request) => request.url === '/auth/login')).toHaveLength(1);
  });

  it('lets a corrected address be tried at once, because a pause belongs to the address it was earned on', async () => {
    fakeTheClock();
    auth.onPost('/auth/login').reply(429, PAUSED, { 'retry-after': '300' });
    renderScreen();

    await signIn();
    await waitFor(() => expect(screen.getByTestId('sign-in-paused')).toBeTruthy());

    fireEvent.changeText(screen.getByTestId('email-input'), 'member@diaspora.example');

    expect(screen.queryByTestId('sign-in-paused')).toBeNull();
    expect(signInButton().props.accessibilityLabel).toBe('Sign in');
    expect(signInButton().props.accessibilityState).toMatchObject({ disabled: false });
  });

  it('shows the server’s words when a 429 gives no wait to count down', async () => {
    auth.onPost('/auth/login').reply(429, { detail: 'Too many requests.' });
    renderScreen();

    await signIn();

    await waitFor(() => expect(screen.getByText('Too many requests.')).toBeTruthy());
    expect(screen.queryByTestId('sign-in-paused')).toBeNull();
    expect(signInButton().props.accessibilityLabel).toBe('Sign in');
  });
});

/**
 * Signing in during the wait keeps an account its member asked to delete
 * (backend #136, 21 Dec 2026). The sign-in that did so carries
 * `deletionCancelled`, and the member is told once, in the server's words.
 */
describe('a sign-in that cancels a waiting deletion', () => {
  const WELCOME_BACK = 'Welcome back. Your account will not be deleted.';
  const envelope = <T,>(data: T) => ({ data, meta: { requestId: 'r', correlationId: 'c', timestamp: 'now' } });

  /** The toast is put up 50 ms after it is asked for: this waits past that. */
  async function settle() {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 150));
    });
  }

  beforeEach(() => {
    (router.replace as jest.Mock).mockClear();
  });

  afterEach(() => {
    useAuthStore.setState({ status: 'unknown', isAuthenticated: false, user: null, access: null, sessionId: null });
    __setSessionForTests(null);
  });

  it('says so once, in the server’s words, as the member goes on into the app', async () => {
    auth.onPost('/auth/login').reply(
      200,
      envelope({
        ...buildAuthenticationResult(),
        deletionCancelled: { wasScheduledFor: '2027-01-20T10:00:00Z', message: WELCOME_BACK },
      })
    );
    renderScreen();

    await signIn();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/(tabs)'));
    await settle();

    expect(screen.getByText('Account deletion cancelled')).toBeTruthy();
    expect(screen.getByText(WELCOME_BACK)).toBeTruthy();
  });

  it('says nothing of the kind on any other sign-in', async () => {
    auth.onPost('/auth/login').reply(200, envelope({ ...buildAuthenticationResult(), deletionCancelled: null }));
    renderScreen();

    await signIn();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/(tabs)'));
    await settle();

    expect(screen.queryByText('Account deletion cancelled')).toBeNull();
    expect(screen.queryByText(WELCOME_BACK)).toBeNull();
  });
});
