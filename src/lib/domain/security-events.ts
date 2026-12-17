// ─────────────────────────────────────────────────────────────────────────────
// A member's security activity, as the server records it (VI-045)
//
// Settings → Security activity used to render three events seeded in the trust
// store: a sign-in "from iPhone 15 Pro (London, UK)" at IP 82.165.97.12, a
// privacy change and a passport upload. Every member saw them as their own
// history, under a line calling them "tamper-proof read-only security events
// preserved on secure ledger storage". None of it had happened.
//
// The server has always kept the real history: `GET /auth/security-events`
// returns the caller's own events, newest first, up to 200. This module decides
// what of it a member is shown and in what words.
// ─────────────────────────────────────────────────────────────────────────────

import type { SecurityEvent } from '@/types/auth';
import type { StatusTone } from '@/lib/domain/status-tone';

/** The most the server returns in one read (`GetSecurityEventsQueryHandler.MaxLimit`). */
export const SECURITY_EVENTS_LIMIT = 200;

/**
 * Events recorded for the platform's own bookkeeping, not for the member.
 *
 * A session renews its token every few minutes, so `TokenRefreshed` is most of
 * any account's history (38 of the newest 50 on a live account, 17 Dec 2026),
 * and "Refresh token rotated" forty times over would bury the sign-in a member
 * came to check. A replayed token is a different matter: that is
 * `RefreshTokenReuseDetected`, and it is shown.
 */
const ROUTINE = new Set(['TokenRefreshed']);

/** What each kind of event is called on the screen. The server's own description follows it. */
const TITLES: Record<string, string> = {
  RegistrationCompleted: 'Account created',
  LoginSucceeded: 'Signed in',
  LoginFailed: 'Sign-in failed',
  LoginBlocked: 'Sign-in blocked',
  TemporaryLockoutTriggered: 'Sign-in paused after failed attempts',
  LogoutSucceeded: 'Signed out',
  RefreshTokenReuseDetected: 'A session was ended to protect your account',
  SessionRevoked: 'A session was ended',
  AllSessionsRevoked: 'Signed out on every device',
  PasswordChanged: 'Password changed',
  PasswordResetRequested: 'Password reset requested',
  PasswordResetCompleted: 'Password reset',
  PhoneVerified: 'Phone number confirmed',
  OtpIssued: 'Code sent',
  OtpVerificationFailed: 'Code not accepted',
  OtpAttemptLimitReached: 'Too many codes tried',
  AccessStateChanged: 'Account access changed',
  AccountSuspended: 'Account suspended',
  AccountLocked: 'Account locked',
  AccountDisabled: 'Account disabled',
  AccountReinstated: 'Account reinstated',
  ProfileUpdated: 'Profile updated',
  DeviceRegistered: 'Device registered',
  VerificationRequested: 'Verification requested',
  TrustDecisionApplied: 'Verification decision',
  RoleAssigned: 'Role changed',
  EmailChangeRequested: 'Email change requested',
  EmailChanged: 'Email address changed',
  StepUpGranted: 'Identity confirmed',
};

/** The title for an event type. A type this build has never heard of reads as words, not as its key. */
export function securityEventTitle(type: string): string {
  return TITLES[type] ?? (type.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/^./, (c) => c.toUpperCase()) || 'Account event');
}

/** The events a member is shown, newest first as the server sends them. */
export function memberSecurityEvents(events: readonly SecurityEvent[]): SecurityEvent[] {
  return events.filter((event) => !ROUTINE.has(event.type));
}

/**
 * How loudly an event is marked. Most are not marked at all: a pill on every
 * row would say nothing. A warning is worth a second look; a critical event is
 * one the member should act on.
 */
export function securityEventTone(severity: string): { tone: StatusTone; label: string } | null {
  switch (severity) {
    case 'Warning':
      return { tone: 'warning', label: 'Check this' };
    case 'Critical':
      return { tone: 'negative', label: 'Important' };
    default:
      return null;
  }
}
