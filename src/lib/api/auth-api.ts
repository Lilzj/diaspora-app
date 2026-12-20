// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Identity client, certified arm (Remediation Wave A)
//
// Every route in this file is real. Each was read from
// `Diaspora.Api/Identity/Controllers/AuthController.cs` at HEAD rather than from
// a phase report, and each request body matches the `Diaspora.Contracts` record
// it binds to.
//
//   POST /auth/register        RegisterRequest      -> RegistrationResponse
//   POST /auth/verify-phone    VerifyPhoneRequest   -> AuthenticationResponse
//   POST /auth/resend-otp      ResendOtpRequest     -> OtpChallengeResponse
//   POST /auth/otp/start       RequestSignInOtpRequest -> OperationAcknowledgedResponse
//   POST /auth/otp/sign-in     OtpSignInRequest     -> AuthenticationResponse
//   POST /auth/login           LoginRequest         -> AuthenticationResponse
//   POST /auth/refresh         RefreshTokenRequest  -> AuthenticationResponse
//   POST /auth/logout          LogoutRequest        -> OperationAcknowledgedResponse
//   GET  /auth/me                                   -> UserProfileResponse
//   POST /auth/phone/change    ChangePhoneNumberRequest -> OtpChallengeResponse
//   POST /auth/phone/change/confirm ConfirmPhoneNumberChangeRequest -> PhoneIdentityResponse
//
// ── The two routes this file exists to correct ───────────────────────────────
//
// The client called `POST /auth/otp/send` and `POST /auth/otp/verify`. Neither
// has ever existed on this platform. The backend serves `otp/start` and
// `otp/sign-in`, and its own XML documentation names the client as the intended
// consumer of both. Every member sign-in 404'd.
//
// ── Why there are two transports ─────────────────────────────────────────────
//
// `apiClient` attaches a bearer token and, since Wave A, retries a 401 by
// refreshing. Neither behaviour is wanted here:
//
//   * The anonymous routes have no session to attach, and sending a *stale*
//     bearer to `otp/sign-in` is how a signed-out member gets a 401 from a route
//     that should have accepted them.
//   * `refresh` is what the 401 interceptor calls. Routing it back through the
//     interceptor would recurse until the stack gave out.
//
// So the anonymous surface uses `authTransport` — the same base URL, the same
// timeout, no interceptors — and only the two authenticated routes use
// `apiClient`.
//
// ── Registration is two calls, not one ───────────────────────────────────────
//
// `POST /auth/register` deliberately returns **no tokens**: an unverified
// account holds no usable access, which is the property the two-step design
// exists to guarantee. `POST /auth/verify-phone` issues the first pair. A client
// that treated registration as sign-in — as this one did, with a hard-coded
// `userId: 'user-123'` and the literal string `mock_access_token` — was not
// simply skipping a call; it was asserting an access state the server had
// refused to grant.
// ─────────────────────────────────────────────────────────────────────────────

import axios, { type AxiosRequestConfig } from 'axios';
import { Platform } from 'react-native';
import { apiClient, API_BASE_URL, REQUEST_TIMEOUT_MS } from '../transport/apiClient';
import { installationIdentifier } from '../platform/installation-identifier';
import {
  IntegrationError,
  integrationError,
  toIntegrationError,
  parseRetryAfter,
} from '../integrations/errors';
import type { EmailIdentityState } from './integrations-gap-api';
import type {
  AuthSession,
  AuthenticationResult,
  ChangePasswordRequestBody,
  DeviceDescriptor,
  ForgotPasswordRequestBody,
  SecurityEvent,
  LogoutRequestBody,
  OperationAcknowledged,
  OtpChallenge,
  OtpSignInRequestBody,
  PasswordLoginRequestBody,
  PlatformEnvelope,
  RegisterRequestBody,
  RegistrationResult,
  ResendOtpRequestBody,
  ResetPasswordRequestBody,
  StartOtpRequestBody,
  UserProfile,
  VerifyPhoneRequestBody,
} from '@/types/auth';

const ROOT = '/auth';

/** The interceptor-free transport. See the file header for why it exists. */
export const authTransport = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: REQUEST_TIMEOUT_MS,
});

// ── Device descriptor ────────────────────────────────────────────────────────

let cachedDevice: Promise<DeviceDescriptor> | null = null;

/**
 * What this device calls itself, for the server's session list.
 *
 * Every token-issuing route accepts these and the client sent none of them, so
 * `GET /auth/sessions` had nothing to distinguish one row from another — which
 * makes "revoke the session on my lost phone" impossible to do correctly.
 *
 * Resolved lazily and cached: `expo-constants` reads a bundled manifest, and
 * the identifier is a storage read, and doing either on every sign-in attempt
 * buys nothing.
 */
export function describeDevice(): Promise<DeviceDescriptor> {
  cachedDevice ??= resolveDevice();
  return cachedDevice;
}

async function resolveDevice(): Promise<DeviceDescriptor> {
  let appVersion: string | undefined;
  let deviceName: string | undefined;

  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Constants = require('expo-constants').default;
    appVersion = Constants?.expoConfig?.version ?? undefined;
    deviceName = Constants?.deviceName ?? undefined;
  } catch {
    // A build without expo-constants still has to be able to sign in.
  }

  return {
    // One per installation, not Expo's `sessionId`, which is new every launch:
    // the server's shared-device check (D-13) compares these across accounts.
    deviceIdentifier: await installationIdentifier(),
    deviceName: deviceName ?? `Diaspora on ${Platform.OS}`,
    platform: Platform.OS,
    appVersion,
  };
}

// ── Error mapping ────────────────────────────────────────────────────────────

// The existing taxonomy already names this surface: `identity.phone` is the
// provider §21–§23 defined for phone-based identity, and `identity.signIn` is
// its capability. Minting `diaspora.identity` / `identity.authentication`
// instead would have been a second vocabulary for the same thing — which is how
// two error catalogues start.
const CAPABILITY = 'identity.signIn';
const PROVIDER = 'identity.phone';

/** Pulls the human-readable half out of an RFC 9457 problem document. */
function problemDetail(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  const problem = payload as { detail?: unknown; title?: unknown; message?: unknown };
  for (const candidate of [problem.detail, problem.title, problem.message]) {
    if (typeof candidate === 'string' && candidate.trim() !== '') return candidate;
  }
  return undefined;
}

/**
 * `Identity.Otp.DeliveryFailed`: the server answered, and the text carrying the
 * code did not go (16 Dec 2026). Compared without case: the casing of a code is
 * the server's, and the meaning is not.
 */
const CODE_NOT_SENT = 'identity.otp.deliveryfailed';

function isCodeNotSent(payload: unknown): boolean {
  return problemCode(payload)?.toLowerCase() === CODE_NOT_SENT;
}

/**
 * The account was created, and its first code could not be sent (16 Dec 2026).
 *
 * `RegisterUserCommandHandler` keeps the account when the text fails, "so the
 * member can request a code from the resend endpoint without re-entering
 * everything", and answers 503 `Identity.Otp.DeliveryFailed`. The app read that
 * as "Diaspora could not be reached" and left the details in place, so the
 * member's retry registered again and was refused: "An account already exists
 * for this phone number". This is not an error to retry. The caller goes on to
 * the code screen, which offers to send the code.
 */
export class RegistrationCodeNotSentError extends Error {
  constructor() {
    super('Your account was created, but the code could not be sent.');
    this.name = 'RegistrationCodeNotSentError';
  }
}

/**
 * `Identity.User.PhoneNotConfirmed`: the password is right, and the account's phone was
 * never confirmed because its first code was never sent (16 Dec 2026). Answered only once
 * the password is proved.
 */
const PHONE_NOT_CONFIRMED = 'identity.user.phonenotconfirmed';

/**
 * Signing in found an account whose sign-up stopped before the phone was confirmed.
 *
 * Not a wrong password, and nothing for support to do: the member confirms the phone
 * (`resend-otp`, then `verify-phone`), which also signs them in. Registering again is
 * refused, because the account exists, so before 16 Dec 2026 this member had no way on.
 */
export class PhoneNotConfirmedError extends Error {
  constructor() {
    super('Confirm your phone number to finish signing up.');
    this.name = 'PhoneNotConfirmedError';
  }
}

function attemptsRemaining(payload: unknown): number | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  const value = (payload as { attemptsRemaining?: unknown }).attemptsRemaining;
  return typeof value === 'number' ? value : undefined;
}

/**
 * Maps a failed identity call onto the shared integration error taxonomy.
 *
 * Reusing `IntegrationError` rather than minting an `AuthError` is deliberate:
 * the OTP screens already render `kind`, `hint` and `retryAfterSeconds`, and a
 * second error type would mean a second set of rendering rules that drift.
 *
 * The one mapping worth stating: **a 401 from an anonymous route is a rejected
 * credential, not an expired session.** `otp/sign-in` has no session to expire,
 * so reporting "your session has ended" there would send a member to re-do
 * something they were in the middle of.
 */
function toAuthError(
  cause: unknown,
  options: { anonymous: boolean; mutating: boolean }
): never {
  if (axios.isAxiosError(cause) && cause.response) {
    const status = cause.response.status;
    const payload = cause.response.data;
    const detail = problemDetail(payload);

    // The server answered: it is the text that did not go. "Diaspora could not
    // be reached", which a 503 otherwise reads as, says the opposite.
    if (isCodeNotSent(payload)) {
      throw integrationError('ProviderUnavailable', {
        provider: PROVIDER,
        capability: CAPABILITY,
        message: 'Diaspora could not send the code by text.',
        hint: 'Nothing is lost. Try sending it again in a few minutes.',
      });
    }

    if (status === 429) {
      throw integrationError('RateLimited', {
        provider: PROVIDER,
        capability: CAPABILITY,
        message: detail ?? 'Too many attempts.',
        hint: 'Please wait before trying again.',
        retryAfterSeconds: parseRetryAfter(cause.response.headers?.['retry-after']),
      });
    }

    if (status === 401 && options.anonymous) {
      const remaining = attemptsRemaining(payload);

      // **A count of tries left is the whole message** (8 Dec 2026), as on a
      // phone's lock screen: "You have 4 attempts left." and nothing under it.
      // Sign-in sends `attemptsRemaining` for a wrong password and for an
      // address with no account alike, so the count names neither.
      if (remaining != null) {
        throw integrationError('InvalidRequest', {
          provider: PROVIDER,
          capability: CAPABILITY,
          message: `You have ${remaining} ${remaining === 1 ? 'attempt' : 'attempts'} left.`,
        });
      }

      throw integrationError('InvalidRequest', {
        provider: PROVIDER,
        capability: CAPABILITY,
        // **Neither string names a credential.** This branch serves every
        // anonymous 401 — password sign-in, OTP verification, password reset —
        // and `toAuthError` is given no operation to tell them apart. It used to
        // say "That code is not right" and "Check the code and try again",
        // which on the email-and-password sign-in form told a member to check a
        // code nobody had sent them. The server's own `detail` carries the
        // specific message where there is one.
        message: detail ?? 'Those details are not right.',
        hint: 'Check them and try again.',
      });
    }

    if (status === 409) {
      throw integrationError('Conflict', {
        provider: PROVIDER,
        capability: CAPABILITY,
        message: detail ?? 'An account with that number already exists.',
        hint: 'Try signing in instead.',
      });
    }

    if (status === 400 || status === 422) {
      throw integrationError('InvalidRequest', {
        provider: PROVIDER,
        capability: CAPABILITY,
        message: detail ?? 'Some of those details were not accepted.',
        hint: 'Check the highlighted fields and try again.',
      });
    }

    if (status === 403) {
      throw integrationError('PermissionDenied', {
        provider: PROVIDER,
        capability: CAPABILITY,
        message: detail ?? 'This account cannot sign in right now.',
        hint: 'Contact support if you think this is wrong.',
      });
    }
  }

  throw toIntegrationError(cause, {
    provider: PROVIDER,
    capability: CAPABILITY,
    mutating: options.mutating,
  });
}

function unwrap<T>(payload: PlatformEnvelope<T> | undefined, what: string): T {
  const data = payload?.data;
  if (data == null) {
    // A 2xx with no payload is a contract violation, not a success. Treating it
    // as one is how a client ends up "signed in" holding nothing.
    throw integrationError('BackendUnavailable', {
      provider: PROVIDER,
      capability: CAPABILITY,
      message: `${what} did not complete.`,
      hint: 'Please try again.',
    });
  }
  return data;
}

/** Guards the one thing that must never be half-present. */
function assertSession(result: AuthenticationResult): AuthenticationResult {
  if (!result?.tokens?.accessToken || !result?.tokens?.refreshToken || !result?.user?.id) {
    throw integrationError('BackendUnavailable', {
      provider: PROVIDER,
      capability: CAPABILITY,
      message: 'Sign-in did not complete.',
      hint: 'Please try again.',
    });
  }
  return result;
}

// ── Registration ─────────────────────────────────────────────────────────────

/**
 * Creates the account and sends the first verification code.
 *
 * Returns no tokens by design. The caller must take `verification` to the OTP
 * screen and redeem it through {@link verifyPhone}.
 */
export async function register(body: RegisterRequestBody): Promise<RegistrationResult> {
  try {
    const response = await authTransport.post<PlatformEnvelope<RegistrationResult>>(
      `${ROOT}/register`,
      body
    );
    return unwrap(response.data, 'Registration');
  } catch (cause) {
    // Only the body is read, so no axios check is needed: anything without one is not this.
    if (isCodeNotSent((cause as { response?: { data?: unknown } } | null)?.response?.data)) {
      throw new RegistrationCodeNotSentError();
    }
    return toAuthError(cause, { anonymous: true, mutating: true });
  }
}

/**
 * `POST /auth/password-check` — would registration accept this password? (14 Oct 2026)
 *
 * The password is typed on the second registration screen and only submitted with the
 * account, three screens later, so a refused one ("too common") was reported at the
 * end. This asks the same server policy at the password step.
 *
 * `null` means no answer (offline, timeout): not a refusal. The member may go on, and
 * registration still checks the password when it creates the account.
 */
export async function checkPassword(body: {
  password: string;
  email?: string;
  fullName?: string;
}): Promise<{ accepted: true } | { accepted: false; message: string } | null> {
  try {
    await authTransport.post(`${ROOT}/password-check`, body);
    return { accepted: true };
  } catch (cause) {
    if (axios.isAxiosError(cause) && cause.response?.status === 400) {
      const data = cause.response.data as { detail?: string; title?: string } | undefined;
      return {
        accepted: false,
        message: data?.detail || data?.title || 'Diaspora cannot accept this password. Choose a different one.',
      };
    }
    return null;
  }
}

/** Redeems the registration code. This is the call that issues the first token pair. */
export async function verifyPhone(
  body: Omit<VerifyPhoneRequestBody, keyof DeviceDescriptor>
): Promise<AuthenticationResult> {
  try {
    const response = await authTransport.post<PlatformEnvelope<AuthenticationResult>>(
      `${ROOT}/verify-phone`,
      { ...body, ...(await describeDevice()) }
    );
    return assertSession(unwrap(response.data, 'Verification'));
  } catch (cause) {
    return toAuthError(cause, { anonymous: true, mutating: false });
  }
}

// Passwordless sign-in (`otp/start`, `otp/sign-in`) was removed from the client on
// 5 Oct 2026: email and password is the only way to sign in. Codes are used only
// to verify a phone number.

/** Requests a replacement code. Returns the real cooldown, attempt and resend budget. */
export async function resendOtp(body: ResendOtpRequestBody): Promise<OtpChallenge> {
  try {
    const response = await authTransport.post<PlatformEnvelope<OtpChallenge>>(
      `${ROOT}/resend-otp`,
      body
    );
    return unwrap(response.data, 'Resending the code');
  } catch (cause) {
    return toAuthError(cause, { anonymous: true, mutating: true });
  }
}

/**
 * Sign in with an email address and a password.
 *
 * ── Why this replaced the one-time code ─────────────────────────────────────
 *
 * Sign-in used to be `startOtpSignIn` + `otpSignIn`: two calls, and an **SMS on
 * every single sign-in**. A password costs nothing to deliver. SMS is now spent
 * only on phone verification — the one thing a message actually proves, and a
 * once-per-account event rather than a once-per-session one.
 *
 * This function existed before any screen called it, recorded as a frontend gap
 * (UAT-021). It is now the only sign-in the application performs.
 */
export async function loginWithPassword(
  body: Omit<PasswordLoginRequestBody, keyof DeviceDescriptor>
): Promise<AuthenticationResult> {
  try {
    const response = await authTransport.post<PlatformEnvelope<AuthenticationResult>>(
      `${ROOT}/login`,
      { ...body, ...(await describeDevice()) }
    );
    return assertSession(unwrap(response.data, 'Sign-in'));
  } catch (cause) {
    const code = problemCode((cause as { response?: { data?: unknown } } | null)?.response?.data);
    if (code?.toLowerCase() === PHONE_NOT_CONFIRMED) {
      throw new PhoneNotConfirmedError();
    }
    return toAuthError(cause, { anonymous: true, mutating: false });
  }
}

// ── Password lifecycle ───────────────────────────────────────────────────────
//
// None of the three below had a client function or a screen before this change,
// which is how the platform reached a state where `settings/delete-account`
// **required** the password while the product offered no way to change it, no
// way to recover it, and never asked for it at sign-in. A member who forgot the
// password they set at registration could not delete their own account
// (UAT-127). The routes were deployed and answering the whole time.

/**
 * Starts account recovery.
 *
 * **Always resolves**, whether or not the address belongs to an account: the
 * server answers identically either way so that this endpoint cannot be used to
 * discover who has registered. Treat a success as "if that address exists, a
 * code is on its way" and never as confirmation the account is real.
 *
 * The member is identified by **email** — the credential they actually use —
 * but the code is delivered by **SMS to the phone on the account**, because the
 * deployment has no configured email sender. The server's acknowledgement says
 * so, and the screen shows the server's sentence rather than inventing one.
 */
export async function forgotPassword(
  body: ForgotPasswordRequestBody
): Promise<OperationAcknowledged> {
  try {
    const response = await authTransport.post<PlatformEnvelope<OperationAcknowledged>>(
      `${ROOT}/forgot-password`,
      body
    );
    return unwrap(response.data, 'Account recovery');
  } catch (cause) {
    return toAuthError(cause, { anonymous: true, mutating: true });
  }
}

/**
 * Completes recovery with the code from {@link forgotPassword}.
 *
 * **Every session is revoked on success**, including this device's — which is
 * the point: a member resetting a password they may have lost control of should
 * not leave an attacker's session alive. The caller must send them to sign in
 * again rather than assuming the current tokens still work.
 */
export async function resetPassword(
  body: ResetPasswordRequestBody
): Promise<OperationAcknowledged> {
  try {
    const response = await authTransport.post<PlatformEnvelope<OperationAcknowledged>>(
      `${ROOT}/reset-password`,
      body
    );
    return unwrap(response.data, 'Password reset');
  } catch (cause) {
    return toAuthError(cause, { anonymous: true, mutating: true });
  }
}

/**
 * Changes the password of a member who is already signed in.
 *
 * Requires the current password, so a stolen unlocked handset cannot lock the
 * owner out of their own account. On `apiClient` rather than `authTransport`
 * because it is an authenticated call and should carry the interceptor.
 */
export async function changePassword(
  body: ChangePasswordRequestBody
): Promise<OperationAcknowledged> {
  try {
    const response = await apiClient.post<PlatformEnvelope<OperationAcknowledged>>(
      `${ROOT}/change-password`,
      body
    );
    return unwrap(response.data, 'Password change');
  } catch (cause) {
    return toAuthError(cause, { anonymous: false, mutating: true });
  }
}

// ── Email verification (Phase 9, 5 Oct 2026) ─────────────────────────────────
//
// Served by `GET /auth/email` and `POST /auth/email/verification`, shaped to the
// `EmailIdentityState` the gap adapter (FRONTEND-PHASE16-GAP-008) always read.
// The link in the email opens a page on the API that verifies only when its
// button is pressed, so there is no deep link to handle here: the member comes
// back to the app and this query reads the new state.

/** The member's address and whether they have proven they receive mail there. */
export async function fetchEmailIdentity(): Promise<EmailIdentityState> {
  try {
    const response = await apiClient.get<PlatformEnvelope<EmailIdentityState>>(`${ROOT}/email`);
    return unwrap(response.data, 'Loading your email address');
  } catch (cause) {
    throw toIntegrationError(cause, { mutating: false });
  }
}

/**
 * Sends a verification link. The server allows one a minute and six a day; a
 * refusal arrives as a rate-limit error whose message says how long to wait.
 */
export async function sendEmailVerification(): Promise<EmailIdentityState> {
  try {
    const response = await apiClient.post<PlatformEnvelope<EmailIdentityState>>(
      `${ROOT}/email/verification`
    );
    return unwrap(response.data, 'Sending the verification email');
  } catch (cause) {
    // An unanswered send may still have gone out, so it is reported as unknown,
    // not as a failure the member should immediately retry.
    throw toIntegrationError(cause, { mutating: true });
  }
}

/** What confirming a verification link did. */
export type EmailConfirmOutcome = 'Verified' | 'AlreadyVerified' | 'AddressChanged' | 'Invalid';

/**
 * Confirms a verification link the app opened through an App Link. Anonymous on
 * the server: the signed token is the credential, as on the web page.
 */
export async function confirmEmailLink(token: string): Promise<EmailConfirmOutcome> {
  try {
    const response = await apiClient.post<PlatformEnvelope<{ outcome: EmailConfirmOutcome }>>(
      `${ROOT}/email/confirm`,
      { token }
    );
    return unwrap(response.data, 'Confirming your email').outcome;
  } catch (cause) {
    // Unanswered is not no: the confirmation may have landed. The caller rereads
    // the address's state rather than reporting a failure.
    throw toIntegrationError(cause, { mutating: true });
  }
}

// ── Changing the sign-in address (backend 708ff70, 20 Oct 2026) ──────────────
//
// `PUT /auth/email { address, currentPassword }`. Nothing changes on request: a
// signed link goes to the NEW address and the old one stays the login until it
// is pressed. The answer echoes the address asked for as `pendingAddress`, and
// a later `GET /auth/email` never does (the pending change is a link in a
// mailbox, not a row), so whoever wants to remember it has to keep it.
//
// The server answers the same 200 whether or not another account already uses
// the new address; the difference is only in the email that goes there. So the
// client never says "sent" as if it knew more than that.

/** Why a change request did not go through, in the terms the screen speaks. */
export type EmailChangeRefusal =
  /** 400 `Identity.User.IncorrectCurrentPassword`. */
  | 'wrongPassword'
  /** 400 `Identity.User.EmailChangeSameAddress`. */
  | 'sameAddress'
  /** Any other 400: a malformed address, an empty field. */
  | 'invalid'
  /** 429, with `retryAfterSeconds` when the server named a wait. */
  | 'rateLimited'
  /** 503: email delivery is not configured or the send was refused. Nothing was sent. */
  | 'emailUnavailable'
  /** No answer arrived. The link may have been sent anyway. */
  | 'unanswered'
  /** Anything else: 401, a 5xx other than 503. */
  | 'other';

/** An `IntegrationError` that also says which refusal it is. */
export class EmailChangeError extends IntegrationError {
  readonly refusal: EmailChangeRefusal;

  constructor(refusal: EmailChangeRefusal, base: IntegrationError) {
    super(base);
    this.name = 'EmailChangeError';
    this.refusal = refusal;
  }
}

export function isEmailChangeError(error: unknown): error is EmailChangeError {
  return error instanceof EmailChangeError;
}

export interface EmailChangeRequestBody {
  address: string;
  currentPassword: string;
}

function problemCode(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  const code = (payload as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}

/**
 * Asks to move the sign-in address. Resolves with the server's state, whose
 * `address` is still the old one and whose `pendingAddress` is the new one.
 */
export async function requestEmailChange(body: EmailChangeRequestBody): Promise<EmailIdentityState> {
  try {
    const response = await apiClient.put<PlatformEnvelope<EmailIdentityState>>(`${ROOT}/email`, body);
    return unwrap(response.data, 'Changing your email address');
  } catch (cause) {
    throw toEmailChangeError(cause);
  }
}

function toEmailChangeError(cause: unknown): EmailChangeError {
  const context = { provider: 'email.platform' as const, capability: 'email.change' as const };

  if (axios.isAxiosError(cause) && cause.response) {
    const { status, data, headers } = cause.response;
    const detail = problemDetail(data);
    const code = problemCode(data) ?? '';

    if (status === 400 || status === 422) {
      if (code.endsWith('IncorrectCurrentPassword')) {
        return new EmailChangeError(
          'wrongPassword',
          integrationError('InvalidRequest', {
            ...context,
            message: 'That is not your current password.',
            hint: 'Nothing was changed and no email was sent.',
          })
        );
      }

      if (code.endsWith('EmailChangeSameAddress')) {
        return new EmailChangeError(
          'sameAddress',
          integrationError('InvalidRequest', {
            ...context,
            message: detail ?? 'That is already the email address on your account.',
          })
        );
      }

      return new EmailChangeError(
        'invalid',
        integrationError('InvalidRequest', {
          ...context,
          // "Validation failed" is a title, not a sentence for a member.
          message:
            detail && detail !== 'Validation failed' ? detail : 'That email address was not accepted.',
          hint: 'Check the new address and try again.',
        })
      );
    }

    if (status === 429) {
      const fromHeader = parseRetryAfter(headers?.['retry-after']);
      const fromBody =
        data && typeof data === 'object' && typeof (data as { retryAfter?: unknown }).retryAfter === 'number'
          ? ((data as { retryAfter: number }).retryAfter)
          : null;

      return new EmailChangeError(
        'rateLimited',
        integrationError('RateLimited', {
          ...context,
          message: detail ?? 'Too many attempts.',
          retryAfterSeconds: fromHeader ?? fromBody,
        })
      );
    }

    if (status === 503) {
      // A definite answer: the server refused before sending, or the email
      // provider refused the send. Not indeterminate.
      return new EmailChangeError(
        'emailUnavailable',
        integrationError('ProviderUnavailable', {
          ...context,
          message: detail ?? 'Email delivery is not available right now.',
          hint: 'Nothing was changed. Try again later.',
          isIndeterminate: false,
        })
      );
    }
  }

  const base = toIntegrationError(cause, { ...context, mutating: true });

  if (axios.isAxiosError(cause) && !cause.response) {
    // Unanswered is not no: the request may have reached the server and the
    // link may be on its way.
    return new EmailChangeError('unanswered', base);
  }

  return new EmailChangeError('other', base);
}

// ── Changing the phone number (backend #134, 20 Dec 2026) ────────────────────
//
// Two signed-in steps, in the email change's shape:
//
//   `POST /auth/phone/change { phoneNumber, currentPassword }` checks the
//   password, texts a code to the NEW number and emails the account. Nothing
//   changes yet. Asking again, with the password, replaces the last code: this
//   purpose has no separate resend.
//
//   `POST /auth/phone/change/confirm { phoneNumber, code }` changes the number,
//   marks it verified, retires every outstanding code and signs every OTHER
//   session out. The account is emailed.
//
// A number another account already holds gets the same answer as a free one
// and no code. The server says no more than that, so neither does the app.

/** Why a phone change did not go through, in the terms the screen speaks. */
export type PhoneChangeRefusal =
  /** 400 `Identity.User.IncorrectCurrentPassword`. */
  | 'wrongPassword'
  /** 400 `Identity.User.PhoneChangeSameNumber`. */
  | 'sameNumber'
  /** 400 `Identity.Otp.IncorrectCode`. One attempt is spent. */
  | 'wrongCode'
  /** 400 `Identity.Otp.Expired`. */
  | 'expiredCode'
  /** 404 `Identity.Otp.NotFound`: no code was sent to that number for this member. */
  | 'noCode'
  /** 409 `Identity.User.PhoneAlreadyRegistered`: another account took it after the code was sent. */
  | 'numberTaken'
  /** 409 `Identity.Otp.AlreadyUsed`. */
  | 'codeUsed'
  /** Any other 400: a malformed number or code, an empty field. */
  | 'invalid'
  /** 429: password attempts, codes per hour, or code attempts. */
  | 'rateLimited'
  /** 503 `Identity.Otp.DeliveryFailed`: the text was not sent. Nothing changed. */
  | 'smsUnavailable'
  /** No answer arrived. The code may have been sent, or the number changed. */
  | 'unanswered'
  /** Anything else: 401, a 5xx other than 503. */
  | 'other';

/** An `IntegrationError` that also says which refusal it is. */
export class PhoneChangeError extends IntegrationError {
  readonly refusal: PhoneChangeRefusal;

  constructor(refusal: PhoneChangeRefusal, base: IntegrationError) {
    super(base);
    this.name = 'PhoneChangeError';
    this.refusal = refusal;
  }
}

export function isPhoneChangeError(error: unknown): error is PhoneChangeError {
  return error instanceof PhoneChangeError;
}

/** `PhoneIdentityResponse`: the number on the account, masked, and whether it is verified. */
export interface PhoneIdentityState {
  phoneNumber: string;
  isVerified: boolean;
  verifiedAt?: string | null;
}

/** Checks the password and texts a code to the new number. Resolves with the code's limits. */
export async function requestPhoneChange(body: { phoneNumber: string; currentPassword: string }): Promise<OtpChallenge> {
  try {
    const response = await apiClient.post<PlatformEnvelope<OtpChallenge>>(`${ROOT}/phone/change`, body);
    return unwrap(response.data, 'Changing your phone number');
  } catch (cause) {
    throw toPhoneChangeError(cause);
  }
}

/** Confirms the code: the number on the account becomes the new one. */
export async function confirmPhoneChange(body: { phoneNumber: string; code: string }): Promise<PhoneIdentityState> {
  try {
    const response = await apiClient.post<PlatformEnvelope<PhoneIdentityState>>(`${ROOT}/phone/change/confirm`, body);
    return unwrap(response.data, 'Confirming your new phone number');
  } catch (cause) {
    throw toPhoneChangeError(cause);
  }
}

function toPhoneChangeError(cause: unknown): PhoneChangeError {
  const context = { provider: 'sms.platform' as const, capability: 'sms.verification' as const };
  const refuse = (
    refusal: PhoneChangeRefusal,
    kind: 'InvalidRequest' | 'Conflict',
    message: string,
    hint?: string
  ) => new PhoneChangeError(refusal, integrationError(kind, { ...context, message, hint }));

  if (axios.isAxiosError(cause) && cause.response) {
    const { status, data, headers } = cause.response;
    const detail = problemDetail(data);
    const code = problemCode(data) ?? '';

    if (code.endsWith('IncorrectCurrentPassword')) {
      return refuse('wrongPassword', 'InvalidRequest', 'That is not your current password.', 'Nothing was changed and no code was sent.');
    }
    if (code.endsWith('PhoneChangeSameNumber')) {
      return refuse('sameNumber', 'InvalidRequest', 'That is already the phone number on your account.');
    }
    if (code.endsWith('Otp.IncorrectCode')) {
      return refuse('wrongCode', 'InvalidRequest', 'That code is not right.', 'Check the code in the text and try again.');
    }
    if (code.endsWith('Otp.Expired')) {
      return refuse('expiredCode', 'InvalidRequest', 'That code has expired.', 'Send a new code and use the latest one.');
    }
    if (code.endsWith('Otp.NotFound')) {
      return refuse('noCode', 'InvalidRequest', 'No code was sent to that number.', 'Send a code to the new number first.');
    }
    if (code.endsWith('PhoneAlreadyRegistered')) {
      return refuse('numberTaken', 'Conflict', 'That number is now on another Diaspora account.', 'Your number was not changed.');
    }
    if (code.endsWith('Otp.AlreadyUsed')) {
      return refuse('codeUsed', 'Conflict', 'That code has already been used.', 'Send a new code if your number has not changed.');
    }

    if (status === 429) {
      const fromHeader = parseRetryAfter(headers?.['retry-after']);
      const fromBody =
        data && typeof data === 'object' && typeof (data as { retryAfter?: unknown }).retryAfter === 'number'
          ? ((data as { retryAfter: number }).retryAfter)
          : null;

      return new PhoneChangeError(
        'rateLimited',
        integrationError('RateLimited', {
          ...context,
          message: detail ?? 'Too many attempts.',
          retryAfterSeconds: fromHeader ?? fromBody,
        })
      );
    }

    if (status === 503) {
      // A definite answer: the text was not sent. Not indeterminate.
      return new PhoneChangeError(
        'smsUnavailable',
        integrationError('ProviderUnavailable', {
          ...context,
          message: 'We could not send the text just now.',
          hint: 'Nothing was changed. Try again later.',
          isIndeterminate: false,
        })
      );
    }

    if (status === 400 || status === 422) {
      return refuse(
        'invalid',
        'InvalidRequest',
        // "Validation failed" is a title, not a sentence for a member.
        detail && detail !== 'Validation failed' ? detail : 'That was not accepted.',
        'Check the number and the code, and try again.'
      );
    }
  }

  const base = toIntegrationError(cause, { ...context, mutating: true });

  if (axios.isAxiosError(cause) && !cause.response) {
    // Unanswered is not no: the code may be on its way, or the number changed.
    return new PhoneChangeError('unanswered', base);
  }

  return new PhoneChangeError('other', base);
}

// ── Session lifecycle ────────────────────────────────────────────────────────

/**
 * Rotates a refresh token for a new pair.
 *
 * Anonymous by design: the refresh token *is* the credential, and the access
 * token it replaces has usually expired by the time this runs. Deliberately on
 * `authTransport` — this is the function the 401 interceptor calls, and routing
 * it through that interceptor would recurse.
 */
export async function refreshSession(refreshToken: string): Promise<AuthenticationResult> {
  try {
    const response = await authTransport.post<PlatformEnvelope<AuthenticationResult>>(
      `${ROOT}/refresh`,
      { refreshToken }
    );
    return assertSession(unwrap(response.data, 'Session refresh'));
  } catch (cause) {
    return toAuthError(cause, { anonymous: true, mutating: false });
  }
}

/**
 * Ends the server-side session.
 *
 * On `apiClient` because it needs the bearer, with retry suppressed: if the
 * access token has already expired there is nothing to gain by refreshing it in
 * order to invalidate it, and a member signing out must not be made to wait on a
 * token round trip.
 */
export async function logout(body: LogoutRequestBody = {}): Promise<void> {
  await apiClient.post<PlatformEnvelope<OperationAcknowledged>>(`${ROOT}/logout`, body, {
    skipAuthRetry: true,
  } as AxiosRequestConfig);
}

/** The signed-in member's own profile. */
/**
 * `PUT /auth/profile/avatar { mediaId }` (20 Oct 2026): one of the member's own
 * image uploads becomes their photo, everywhere (creator profile included).
 * Answers an absolute, unsigned address.
 */
export async function setProfileAvatar(mediaId: string): Promise<{ avatarUrl: string | null }> {
  const response = await apiClient.put<PlatformEnvelope<{ avatarUrl: string | null }>>(`${ROOT}/profile/avatar`, {
    mediaId,
  });
  return unwrap(response.data, 'Saving your photo');
}

export async function fetchCurrentUser(): Promise<UserProfile> {
  const response = await apiClient.get<PlatformEnvelope<UserProfile>>(`${ROOT}/me`);
  return unwrap(response.data, 'Loading your profile');
}

// ── Sessions (Remediation Wave B′) ───────────────────────────────────────────
//
// `profile/account-security.tsx` listed sessions from `store/trust.ts` and
// "revoked" them by removing a row from that store. It then told the member
// "Security credentials revoked successfully."
//
// Nothing was revoked. The refresh token on the device they were worried about
// stayed valid for its full lifetime, and — before Wave A — sign-out did not
// revoke server-side either, so there was no path by which that device ever lost
// access. Of the twelve inert affordances the audit found, this is the one that
// made a security promise the platform did not keep.

/** Every session on the account, newest activity first. */
export async function fetchSessions(
  options: { includeRevoked?: boolean } = {}
): Promise<AuthSession[]> {
  const response = await apiClient.get<PlatformEnvelope<AuthSession[]>>(`${ROOT}/sessions`, {
    params: { includeRevoked: options.includeRevoked ?? false },
  });
  return unwrap(response.data, 'Loading your sessions') ?? [];
}

/** Ends one session. The device holding it is signed out. */
export async function revokeSession(sessionId: string): Promise<void> {
  await apiClient.delete<PlatformEnvelope<OperationAcknowledged>>(
    `${ROOT}/sessions/${encodeURIComponent(sessionId)}`
  );
}

/**
 * Ends every session except this one.
 *
 * Takes no parameters — the current session is excluded server-side from the
 * ambient identity, and there is deliberately no `exceptCurrent` knob for a
 * client to get wrong.
 */
export async function revokeOtherSessions(): Promise<void> {
  await apiClient.delete<PlatformEnvelope<OperationAcknowledged>>(`${ROOT}/sessions`);
}

/** The account's recent security events. */
export async function fetchSecurityEvents(limit = 50): Promise<SecurityEvent[]> {
  const response = await apiClient.get<PlatformEnvelope<SecurityEvent[]>>(
    `${ROOT}/security-events`,
    { params: { limit } }
  );
  return unwrap(response.data, 'Loading your security history') ?? [];
}
