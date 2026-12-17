/**
 * Security activity is the member's own history, as the server recorded it
 * (visual audit VI-045, 17 Dec 2026).
 *
 * The screen used to render three events seeded in the trust store, a sign-in
 * "from iPhone 15 Pro (London, UK)" at 82.165.97.12 among them, to every member
 * as their own history, and the store stamped that IP on every entry it added.
 * These pin what replaced it: the server's events, without the token renewals
 * that make up most of any account's history, and a screen that says when it
 * could not read them rather than showing anything else.
 */
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/design-system';
import type { SecurityEvent } from '@/types/auth';
import { memberSecurityEvents, securityEventTitle, securityEventTone } from '@/lib/domain/security-events';
import { useTrustStore } from '@/store/trust';
import { APP_ROOT, filesUnder, sourceOf } from '../../lib/__tests__/support/screen-files';
import { blankComments } from '../../lib/__tests__/support/source-text';
import SecurityActivityScreen from '../profile/audit-log';

const mockState = jest.fn();
jest.mock('@/hooks/security-events', () => ({ useSecurityEvents: () => mockState() }));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

/** Shaped as `GET /auth/security-events` answers, in its order: newest first. */
const EVENTS: SecurityEvent[] = [
  { id: 'e1', type: 'TokenRefreshed', severity: 'Informational', description: 'Refresh token rotated.', ipAddress: '192.0.2.10', occurredAt: '2026-12-17T07:10:00Z' },
  { id: 'e2', type: 'LoginSucceeded', severity: 'Informational', description: 'Signed in from SM-S908E.', ipAddress: '192.0.2.10', occurredAt: '2026-12-17T05:58:00Z' },
  { id: 'e3', type: 'LoginFailed', severity: 'Warning', description: 'Incorrect password.', ipAddress: null, occurredAt: '2026-12-06T10:30:00Z' },
  { id: 'e4', type: 'RefreshTokenReuseDetected', severity: 'Critical', description: 'A previously rotated refresh token was replayed.', ipAddress: null, occurredAt: '2026-10-07T20:11:00Z' },
];

/** Every type `SecurityEventType.cs` declares. */
const SERVER_TYPES = [
  'RegistrationCompleted', 'LoginSucceeded', 'LoginFailed', 'LoginBlocked', 'TemporaryLockoutTriggered',
  'LogoutSucceeded', 'TokenRefreshed', 'RefreshTokenReuseDetected', 'SessionRevoked', 'AllSessionsRevoked',
  'PasswordChanged', 'PasswordResetRequested', 'PasswordResetCompleted', 'PhoneVerified', 'OtpIssued',
  'OtpVerificationFailed', 'OtpAttemptLimitReached', 'AccessStateChanged', 'AccountSuspended', 'AccountLocked',
  'AccountDisabled', 'AccountReinstated', 'ProfileUpdated', 'DeviceRegistered', 'VerificationRequested',
  'TrustDecisionApplied', 'RoleAssigned', 'EmailChangeRequested', 'EmailChanged', 'StepUpGranted',
];

function state(overrides: Record<string, unknown> = {}) {
  return {
    events: memberSecurityEvents(EVENTS),
    isLoading: false,
    isUnread: false,
    isEmpty: false,
    refresh: jest.fn(),
    ...overrides,
  };
}

function renderScreen() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <SecurityActivityScreen />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

describe('what a member is shown of their security history', () => {
  it('leaves out token renewals, and keeps a replayed token', () => {
    expect(memberSecurityEvents(EVENTS).map((event) => event.type)).toEqual([
      'LoginSucceeded',
      'LoginFailed',
      'RefreshTokenReuseDetected',
    ]);
  });

  it('names every kind of event the server records in words, never by its key', () => {
    for (const type of SERVER_TYPES) {
      const title = securityEventTitle(type);
      expect(title).not.toBe(type);
      expect(title).not.toMatch(/[a-z][A-Z]/);
    }
    expect(securityEventTitle('SomethingNew')).toBe('Something new');
  });

  it('marks only what is worth a second look', () => {
    expect(securityEventTone('Informational')).toBeNull();
    expect(securityEventTone('Notice')).toBeNull();
    expect(securityEventTone('Warning')).toEqual({ tone: 'warning', label: 'Check this' });
    expect(securityEventTone('Critical')).toEqual({ tone: 'negative', label: 'Important' });
  });
});

describe('the Security activity screen', () => {
  it("shows the server's events in words, with the server's own description and marks", () => {
    mockState.mockReturnValue(state());
    renderScreen();

    expect(screen.getAllByTestId('security-event')).toHaveLength(3);
    expect(screen.getByText('Signed in')).toBeTruthy();
    expect(screen.getByText('Signed in from SM-S908E.')).toBeTruthy();
    expect(screen.getByText('Sign-in failed')).toBeTruthy();
    expect(screen.getByText('Check this')).toBeTruthy();
    expect(screen.getByText('Important')).toBeTruthy();
    expect(screen.queryByText('Refresh token rotated.')).toBeNull();
    // The member's own address since backend #130; one line per event that has one.
    expect(screen.getAllByText('192.0.2.10')).toHaveLength(1);
    expect(screen.getByLabelText('From IP address 192.0.2.10')).toBeTruthy();
  });

  it('says it could not read the history, never that nothing has happened', () => {
    mockState.mockReturnValue(state({ events: [], isUnread: true }));
    renderScreen();

    expect(screen.getByText('Your security activity could not be loaded')).toBeTruthy();
    expect(screen.queryByText('Nothing recorded yet')).toBeNull();
    expect(screen.queryAllByTestId('security-event')).toHaveLength(0);
  });

  it('says so plainly when nothing is recorded', () => {
    mockState.mockReturnValue(state({ events: [], isEmpty: true }));
    renderScreen();

    expect(screen.getByText('Nothing recorded yet')).toBeTruthy();
  });
});

describe('no invented security history', () => {
  const SRC = APP_ROOT.replace(/[\\/]app$/, '');
  const files = filesUnder(SRC);

  it('reads the whole app', () => {
    expect(files.length).toBeGreaterThan(1000);
  });

  it('keeps none of the invented events anywhere in the app', () => {
    const inventions = ['82.165.97.12', 'ios-fp-1234', 'iPhone 15 Pro'];
    const found = files.flatMap((file) => {
      const code = blankComments(sourceOf(file));
      return inventions.filter((text) => code.includes(text)).map((text) => `${file.slice(SRC.length + 1).replace(/\\/g, '/')}: ${text}`);
    });
    expect(found).toEqual([]);
  });

  it('keeps no local audit log, and starts with no devices', () => {
    const store = useTrustStore.getState() as unknown as Record<string, unknown>;
    expect('auditLogs' in store).toBe(false);
    expect('addAuditLog' in store).toBe(false);
    expect(useTrustStore.getState().trustedDevices).toEqual([]);
  });

  it('reads the screen from the server, not the store', () => {
    const screenSource = blankComments(sourceOf(`${APP_ROOT}/profile/audit-log.tsx`));
    expect(screenSource).toContain('useSecurityEvents');
    expect(screenSource).not.toContain('useTrustStore');
  });
});
