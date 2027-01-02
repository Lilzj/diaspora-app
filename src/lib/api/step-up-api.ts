// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — a code from the phone before money moves (2 Jan 2027)
//
// Before money is taken out, and before the place it goes to is changed, the
// server wants a code it texts to the phone on the account. It refuses the
// request with `Identity.StepUp.Required` and says what the code is to confirm
// (`stepUpScope`). These two requests get the code and hand it in; after that the
// same request goes through for a short while, on this device only.
//
// Asking always sends a new code, and only the newest one works.
// ─────────────────────────────────────────────────────────────────────────────

import axios from 'axios';
import { apiClient } from '@/lib/transport/apiClient';
import { IntegrationError, integrationError, parseRetryAfter, toIntegrationError } from '@/lib/integrations/errors';
import type { OtpChallenge } from '@/types/auth';

const ROOT = '/auth/step-up';

export type StepUpRefusal =
  | 'wrongCode'
  /** Out of date, replaced by a newer one, or never sent. */
  | 'codeOver'
  | 'tooManyTries'
  | 'noMoreCodes'
  | 'notSent'
  /** It was handed in before. Whether it still counts is for the request it confirms to find out. */
  | 'codeUsed'
  | 'unanswered'
  | 'other';

export class StepUpError extends IntegrationError {
  readonly refusal: StepUpRefusal;

  constructor(refusal: StepUpRefusal, base: IntegrationError) {
    super(base);
    this.name = 'StepUpError';
    this.refusal = refusal;
  }
}

/** Texts a code to the phone on the account. Resolves with where it went and when the next may be asked for. */
export async function requestStepUpCode(scope: string): Promise<OtpChallenge> {
  try {
    return (await apiClient.post<{ data: OtpChallenge }>(ROOT, { scope })).data.data;
  } catch (cause) {
    throw toStepUpError(cause, 'A text may still be on its way. If it comes, enter its code.');
  }
}

/** Hands the code in. Once this resolves, the request it was for may be sent again. */
export async function confirmStepUp(scope: string, code: string): Promise<void> {
  try {
    await apiClient.post(`${ROOT}/verify`, { scope, code });
  } catch (cause) {
    throw toStepUpError(cause, 'Check your connection, then confirm the code again.');
  }
}

/** The server's word for it, and what it means to whoever holds the phone. */
const REFUSALS: Record<string, { refusal: StepUpRefusal; message: string; hint?: string }> = {
  'Identity.Otp.IncorrectCode': {
    refusal: 'wrongCode',
    message: 'That code is not right.',
    hint: 'Check the code in the text and try again.',
  },
  'Identity.Otp.Expired': {
    refusal: 'codeOver',
    message: 'That code has expired.',
    hint: 'Send a new code and use that one.',
  },
  'Identity.Otp.Superseded': {
    refusal: 'codeOver',
    message: 'We have sent you a newer code.',
    hint: 'Use the one in the latest text.',
  },
  'Identity.Otp.NotFound': {
    refusal: 'codeOver',
    message: 'No code is waiting.',
    hint: 'Send a new code and use that one.',
  },
  'Identity.Otp.AlreadyUsed': { refusal: 'codeUsed', message: 'That code has already been used.' },
  'Identity.Otp.AttemptLimitReached': {
    refusal: 'tooManyTries',
    message: 'Too many wrong codes.',
    hint: 'Send a new code and use that one.',
  },
  'Identity.Otp.ResendLimitReached': {
    refusal: 'noMoreCodes',
    message: 'We cannot send another code for now.',
    hint: 'Use the one in the latest text, or try again in an hour.',
  },
  'Identity.Otp.DeliveryFailed': {
    refusal: 'notSent',
    message: 'We could not send the text.',
    hint: 'Nothing was changed. Try again in a moment.',
  },
};

function toStepUpError(cause: unknown, unansweredHint: string): StepUpError {
  const context = { provider: 'sms.platform' as const, capability: 'sms.verification' as const };
  const say = (refusal: StepUpRefusal, message: string, hint?: string, retryAfterSeconds?: number | null) =>
    new StepUpError(
      refusal,
      integrationError('InvalidRequest', { ...context, message, hint, retryAfterSeconds, isIndeterminate: false })
    );

  if (axios.isAxiosError(cause)) {
    // Unanswered is not no: the text may be on its way.
    if (!cause.response) return say('unanswered', 'We did not hear back.', unansweredHint);

    const { status, data, headers } = cause.response;
    const code = (data as { code?: unknown } | undefined)?.code;
    const known = typeof code === 'string' ? REFUSALS[code] : undefined;
    if (known) return say(known.refusal, known.message, known.hint);

    if (status === 429) {
      return say('other', 'Too many tries.', 'Wait a little, then try again.', parseRetryAfter(headers?.['retry-after']));
    }
  }

  return new StepUpError('other', toIntegrationError(cause, { ...context, mutating: true }));
}
