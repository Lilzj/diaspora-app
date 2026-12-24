/**
 * Logging out asks first (VI-039; owner's decision 17 Dec 2026).
 *
 * "Log out" at the top of the Profile tab signed the member out on one tap, and
 * signing back in takes the email and the password. It now asks; only the
 * dialog's own "Log out" signs out.
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import MockAdapter from 'axios-mock-adapter';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ThemeProvider } from '@/design-system';
import { NotificationProvider } from '@/providers/notification-provider';
import { apiClient } from '@/lib/transport/apiClient';
import { useAuthStore } from '@/store/auth';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useFocusEffect: () => undefined,
  Link: ({ children }: { children: unknown }) => children,
}));

// eslint-disable-next-line import/first
import ProfileScreen from '../(tabs)/profile';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function renderProfile() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <NotificationProvider>
            <ProfileScreen />
          </NotificationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

describe('logging out asks first (VI-039)', () => {
  const realSignOut = useAuthStore.getState().signOut;
  const signOut = jest.fn(async () => undefined);
  let api: MockAdapter;

  beforeEach(() => {
    signOut.mockClear();
    (router.replace as jest.Mock).mockClear();
    useAuthStore.setState({ signOut });
    api = new MockAdapter(apiClient);
    api.onAny().reply(200, { data: {} });
  });

  afterEach(() => {
    api.restore();
    useAuthStore.setState({ signOut: realSignOut });
  });

  it('asks instead of signing out', () => {
    renderProfile();
    fireEvent.press(screen.getByText('Log out'));

    expect(screen.getByText('Log out of Diaspora?')).toBeTruthy();
    expect(screen.getByText('You will need your email and password to sign in again.')).toBeTruthy();
    expect(signOut).not.toHaveBeenCalled();
  });

  it('keeps the member signed in when they cancel', async () => {
    renderProfile();
    fireEvent.press(screen.getByText('Log out'));
    fireEvent.press(screen.getByText('Cancel'));

    await waitFor(() => expect(screen.queryByText('Log out of Diaspora?')).not.toBeOnTheScreen());
    expect(signOut).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('signs out and opens sign-in on the dialog’s Log out', async () => {
    renderProfile();
    fireEvent.press(screen.getByText('Log out'));
    // The header's action and the dialog's answer share their words; the dialog draws last.
    const answers = screen.getAllByText('Log out');
    expect(answers).toHaveLength(2);
    fireEvent.press(answers[1]);

    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/(auth)/login'));
  });
});
