// ─────────────────────────────────────────────────────────────────────────────
// Sign-up when the text with the code fails (16 Dec 2026)
//
// Watched on a device. The SMS provider refused the first code, and the server
// did what its handler says: it kept the account "so the member can request a
// code from the resend endpoint" and answered 503 `Identity.Otp.DeliveryFailed`.
// The app said "Diaspora could not be reached", kept the details, and the
// member's retry registered again: "An account already exists for this phone
// number". And had they reached the code screen, its Resend sent the purpose
// 'verify', which the server does not know, so that was a 400 as well.
// ─────────────────────────────────────────────────────────────────────────────

import fs from 'fs';
import path from 'path';
import MockAdapter from 'axios-mock-adapter';

import {
  authTransport,
  loginWithPassword,
  PhoneNotConfirmedError,
  register,
  RegistrationCodeNotSentError,
  resendOtp,
} from '../api/auth-api';
import { sendOtp } from '../api/integrations-api';
import { isIntegrationError } from '../integrations/errors';
import { withoutComments } from './support/source-text';

const NOT_SENT = {
  type: 'https://diaspora.app/errors/identity.otp.deliveryfailed',
  title: 'Service unavailable',
  status: 503,
  detail: 'The verification code could not be delivered.',
  code: 'Identity.Otp.DeliveryFailed',
};

const REGISTRATION = {
  fullName: 'QA Test',
  phoneNumber: '+23055555555',
  email: 'qa@example.org',
  password: 'A long enough Passw0rd',
  nationality: 'NG',
  countryOfResidence: 'MU',
};

const read = (...parts: string[]) =>
  withoutComments(fs.readFileSync(path.join(__dirname, '..', '..', ...parts), 'utf8'));

let auth: MockAdapter;

beforeEach(() => {
  auth = new MockAdapter(authTransport);
});

afterEach(() => {
  auth.restore();
});

describe('registering when the code cannot be sent', () => {
  it('reports an account that exists, not a server that cannot be reached', async () => {
    auth.onPost('/auth/register').reply(503, NOT_SENT);

    await expect(register(REGISTRATION)).rejects.toBeInstanceOf(RegistrationCodeNotSentError);
  });

  it('still reports an unreachable server as one', async () => {
    auth.onPost('/auth/register').reply(503, { title: 'Service unavailable', status: 503 });

    const failure = await register(REGISTRATION).catch((cause: unknown) => cause);
    expect(failure).not.toBeInstanceOf(RegistrationCodeNotSentError);
    expect(isIntegrationError(failure)).toBe(true);
  });
});

describe('asking for the code again', () => {
  it('names the text as what failed', async () => {
    auth.onPost('/auth/resend-otp').reply(503, NOT_SENT);

    const failure = await resendOtp({ phoneNumber: '+23055555555', purpose: 'PhoneVerification' }).catch(
      (cause: unknown) => cause
    );

    expect(isIntegrationError(failure)).toBe(true);
    expect(failure).toMatchObject({
      kind: 'ProviderUnavailable',
      message: 'Diaspora could not send the code by text.',
    });
  });

  it("sends the server's purpose for a registration code, not the client's word", async () => {
    auth.onPost('/auth/resend-otp').reply(200, {
      data: {
        challengeId: 'c1',
        phoneNumber: '+230•••••555',
        purpose: 'PhoneVerification',
        expiresAt: '2026-12-16T12:10:00Z',
        attemptsRemaining: 5,
        resendAvailableInSeconds: 60,
      },
    });

    await sendOtp({ phoneNumber: '+23055555555', purpose: 'verify' });

    expect(JSON.parse(auth.history.post[0].data)).toEqual({
      phoneNumber: '+23055555555',
      purpose: 'PhoneVerification',
    });
  });
});

describe('the screens', () => {
  it('goes on to the code screen with the details cleared, instead of offering to register again', () => {
    const screen = read('app', '(auth)', 'enable-location.tsx');

    expect(screen).toMatch(
      /if \(cause instanceof RegistrationCodeNotSentError\) \{\s*clearRegistrationDraft\(\);\s*router\.replace\(/
    );
    expect(screen).toContain("codeNotSent: '1'");
  });

  it('says the code was not sent and offers to send it now', () => {
    const screen = read('app', '(auth)', 'otp.tsx');

    expect(screen).toContain("useState(codeNotSent !== '1')");
    expect(screen).toContain("codeNotSent === '1' ? 0 :");
    expect(screen).toContain('title="The code was not sent"');
    expect(screen).toContain("'Send the code'");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Signing in to an account whose phone was never confirmed
//
// The account a failed first text leaves behind could not sign in either: the
// server answered "cannot sign in in its current state", and registering again
// was refused because the account exists. The server now names the step
// (`Identity.User.PhoneNotConfirmed`, once the password is proved), and sign-in
// sends the member to confirm their phone.
// ─────────────────────────────────────────────────────────────────────────────

describe('signing in before the phone is confirmed', () => {
  const PHONE_NOT_CONFIRMED = {
    type: 'https://diaspora.app/errors/identity.user.phonenotconfirmed',
    title: 'Forbidden',
    status: 403,
    detail: 'Confirm your phone number to finish signing up.',
    code: 'Identity.User.PhoneNotConfirmed',
  };

  it('is told apart from every other refusal', async () => {
    auth.onPost('/auth/login').reply(403, PHONE_NOT_CONFIRMED);

    await expect(loginWithPassword({ email: 'qa@example.org', password: 'A long enough Passw0rd' })).rejects.toBeInstanceOf(
      PhoneNotConfirmedError
    );
  });

  it('leaves a refusal for another reason as it was', async () => {
    auth.onPost('/auth/login').reply(403, {
      title: 'Forbidden',
      status: 403,
      detail: 'This account has been disabled.',
      code: 'Identity.User.AccountDisabled',
    });

    const failure = await loginWithPassword({ email: 'qa@example.org', password: 'A long enough Passw0rd' }).catch(
      (cause: unknown) => cause
    );
    expect(failure).not.toBeInstanceOf(PhoneNotConfirmedError);
    expect(isIntegrationError(failure)).toBe(true);
  });

  it('sends the member to confirm their phone, not to an error', () => {
    const screen = read('app', '(auth)', 'login.tsx');

    expect(screen).toMatch(
      /if \(cause instanceof PhoneNotConfirmedError\) \{\s*router\.push\(\{ pathname: '\/\(auth\)\/otp', params: \{ purpose: 'register', codeNotSent: '1' \} \}\);/
    );
  });

  it('asks for the number when sign-in could not supply it, and sends the code there', () => {
    const screen = read('app', '(auth)', 'otp.tsx');

    expect(screen).toContain('phone?: string;');
    expect(screen).toContain('const askForPhone = !phone;');
    expect(screen).toContain('label="The phone number you signed up with"');
    expect(screen).toContain("sendOtp({ phoneNumber: number, purpose: 'verify' })");
    expect(screen).toContain('verifyPhone({ phoneNumber: number, code })');
  });
});
