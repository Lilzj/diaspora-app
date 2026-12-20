/**
 * Changing the phone number (backend #134, 20 Dec 2026).
 *
 * The screen asked for a code with a purpose the server did not know
 * (`changePhone`, through the anonymous resend route) and had nothing that could
 * confirm one, so a member could never change their number. It now asks with
 * the current password and confirms with the code, through the two routes the
 * server built for it, and only then shows the new number as the account's.
 */
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import { apiClient } from '@/lib/transport/apiClient';
import { NotificationProvider } from '@/providers/notification-provider';
import { useAuthStore } from '@/store/auth';
import PhoneScreen from '../verification/phone';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const OLD_NUMBER = '+23057000000';
const NEW_NUMBER = '+23057001234';
const PASSWORD = 'a test password';

/** `OtpChallengeResponse`, as the server answers `POST /auth/phone/change`. */
function challenge(resendAvailableInSeconds = 30) {
  return {
    phoneNumber: '+230******1234',
    purpose: 'PhoneChange',
    expiresAt: '2026-12-20T12:10:00Z',
    attemptsRemaining: 5,
    resendsRemaining: 4,
    resendAvailableInSeconds,
  };
}

let mock: MockAdapter;

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  useAuthStore.setState({
    isAuthenticated: true,
    status: 'authenticated',
    user: {
      userId: 'member-1',
      fullName: 'A member',
      role: 'Member',
      accountState: 'FullCommunityAccess',
      phone: OLD_NUMBER,
      isPhoneVerified: true,
    },
  } as never);
});

afterEach(() => mock.restore());

function renderScreen() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <NotificationProvider>
          <PhoneScreen />
        </NotificationProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

/** Opens the change, types the new number and the password, and asks for a code. */
async function askForCode() {
  renderScreen();
  fireEvent.press(screen.getByText('Change phone number'));
  fireEvent.changeText(screen.getByLabelText('New phone number'), NEW_NUMBER);
  fireEvent.changeText(screen.getByLabelText('Current password'), PASSWORD);
  await act(async () => {
    fireEvent.press(screen.getByText('Send code'));
  });
}

const posted = (path: string) => mock.history.post.filter((request) => request.url === path);

it('sends the new number with the current password, then asks for the code', async () => {
  mock.onPost('/auth/phone/change').reply(200, { data: challenge() });

  await askForCode();

  expect(posted('/auth/phone/change').map((request) => JSON.parse(request.data))).toEqual([
    { phoneNumber: NEW_NUMBER, currentPassword: PASSWORD },
  ]);
  expect(screen.getByText('Enter the code')).toBeTruthy();
  // The old way: a code purpose the server does not know, through the anonymous resend route.
  expect(mock.history.post.some((request) => request.url?.includes('resend-otp'))).toBe(false);
});

it('says when the password is wrong, and stays on the first step', async () => {
  mock.onPost('/auth/phone/change').reply(400, { code: 'Identity.User.IncorrectCurrentPassword', detail: 'Incorrect.' });

  await askForCode();

  expect(screen.getByText('That is not your current password.')).toBeTruthy();
  expect(screen.getByText('Change your number')).toBeTruthy();
});

it('confirms with the code, and only then shows the new number as the account’s', async () => {
  mock.onPost('/auth/phone/change').reply(200, { data: challenge() });
  mock
    .onPost('/auth/phone/change/confirm')
    .reply(200, { data: { phoneNumber: '+230******1234', isVerified: true, verifiedAt: '2026-12-20T12:05:00Z' } });

  await askForCode();
  expect(useAuthStore.getState().user?.phone).toBe(OLD_NUMBER);

  fireEvent.changeText(screen.getByLabelText('Verification code'), '123456');
  await act(async () => {
    fireEvent.press(screen.getByText('Confirm new number'));
  });

  expect(posted('/auth/phone/change/confirm').map((request) => JSON.parse(request.data))).toEqual([
    { phoneNumber: NEW_NUMBER, code: '123456' },
  ]);
  expect(screen.getByText('Your phone number was changed')).toBeTruthy();
  expect(screen.getByText(NEW_NUMBER)).toBeTruthy();
  expect(useAuthStore.getState().user).toMatchObject({ phone: NEW_NUMBER, isPhoneVerified: true });
});

it('says when the code is wrong, and leaves the number as it was', async () => {
  mock.onPost('/auth/phone/change').reply(200, { data: challenge() });
  mock.onPost('/auth/phone/change/confirm').reply(400, { code: 'Identity.Otp.IncorrectCode', detail: 'Incorrect.' });

  await askForCode();
  fireEvent.changeText(screen.getByLabelText('Verification code'), '000000');
  await act(async () => {
    fireEvent.press(screen.getByText('Confirm new number'));
  });

  expect(screen.getByText('That code is not right.')).toBeTruthy();
  expect(useAuthStore.getState().user?.phone).toBe(OLD_NUMBER);
});

it('asks for a new code with the same password, as the server needs', async () => {
  mock.onPost('/auth/phone/change').reply(200, { data: challenge(0) });

  await askForCode();
  await act(async () => {
    fireEvent.press(screen.getByText('Send a new code'));
  });

  expect(posted('/auth/phone/change').map((request) => JSON.parse(request.data))).toEqual([
    { phoneNumber: NEW_NUMBER, currentPassword: PASSWORD },
    { phoneNumber: NEW_NUMBER, currentPassword: PASSWORD },
  ]);
});
