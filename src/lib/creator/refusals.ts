// ─────────────────────────────────────────────────────────────────────────────
// What a creator is told when the server refuses
//
// `toFinancialError` has words for payments and for nothing else. Until 24 Dec 2026 the creator
// pages used them: a reward that costs more points than the person has "has already been
// handled", and a suspended creator was offered a verification that "unlocks payments".
//
// Here each refusal has its own words: what is wrong, then what the person can do about it.
// `creator-refusals-drift.test.ts` works out from the server's source what each press can be
// refused with, and fails when one of those codes has no words, or when words have no code.
// ─────────────────────────────────────────────────────────────────────────────

import {
  FinancialError,
  toFinancialError,
  type FinancialErrorShape,
  type FinancialFailureKind,
  type RequestSafety,
} from '../transport/financial-errors';

type Words = Pick<FinancialErrorShape, 'message' | 'hint' | 'step'>;

/** By the server's codes, which are in its `CreatorErrorCodes.cs`. */
export const CREATOR_REFUSAL_WORDS: Record<string, Words | undefined> = {
  // Any press
  'creator.not-authenticated': {
    message: 'Your session has ended.',
    hint: 'Sign in again to continue.',
  },
  'creator.profile.suspended': {
    message: 'Your creator account is suspended, so this is paused.',
    hint: 'You can still see your work and what you are owed.',
  },
  'creator.profile.restricted': {
    message: 'Some creator features are paused on your account while we review it.',
    hint: 'You can still see your work and what you are owed.',
  },
  'creator.idempotency.in-flight': {
    message: 'This is still going through.',
    hint: 'Wait a moment, then try again. It will not be done twice.',
  },
  // Ten minutes is how long the phone keeps a key (`idempotency.ts`).
  'creator.idempotency.key-reused': {
    message: 'This did not go through.',
    hint: 'Wait ten minutes, then try again.',
  },

  // Rewards. The points are the last thing a redemption takes, so a refused one took none.
  'creator.reward.not-found': {
    message: 'This reward is no longer offered.',
    hint: 'No points were taken. Pull down to see what is on offer now.',
  },
  'creator.reward.not-available': {
    message: 'This reward is not available to you at the moment.',
    hint: 'No points were taken. Pull down to see what you can redeem now.',
  },
  'creator.reward.limit-reached': {
    message: 'You have redeemed this reward as many times as you can.',
    hint: 'No points were taken. You can spend them on another reward.',
  },
  'creator.reward.cooldown': {
    message: 'You redeemed this reward recently, so you cannot redeem it again yet.',
    hint: 'No points were taken. Try again later.',
  },
  'creator.reward.insufficient-points': {
    message: 'You do not have enough points for this reward.',
    hint: 'No points were taken. "How to earn" shows what pays points.',
  },
  'creator.reward.points-unavailable': {
    message: 'Your points cannot be spent at the moment.',
    hint: 'No points were taken. If this goes on, contact support.',
  },
  'creator.signup-bonus.not-eligible': {
    message: 'This bonus is not available on your account.',
    hint: 'If you think this is wrong, support can look into it.',
  },

  // Milestones
  'creator.milestone.not-found': {
    message: 'This milestone is no longer offered.',
    hint: 'Pull down to see your milestones as they are now.',
  },
  'creator.milestone.not-complete': {
    message: 'This milestone is not complete yet.',
    hint: 'Pull down to see how far along you are.',
  },
  'creator.milestone.already-claimed': {
    message: 'You have already claimed this milestone.',
    hint: 'There is nothing more to do.',
  },
  'creator.milestone.expired': {
    message: 'This milestone has expired, so it can no longer be claimed.',
    hint: 'Pull down to see which ones you can still claim.',
  },

  // Challenges
  'creator.challenge.not-found': {
    message: 'This challenge is no longer offered.',
    hint: 'Go back to see the others.',
  },
  'creator.challenge.not-open': {
    message: 'This challenge is not open to join at the moment.',
    hint: 'Go back to see the ones that are.',
  },
  'creator.challenge.not-eligible': {
    message: 'You cannot join this challenge at the moment.',
    hint: 'Go back and open it again to see what it asks for.',
  },
  'creator.challenge.not-joined': {
    message: 'You have not joined this challenge.',
    hint: 'Go back and open it again to see whether you still can.',
  },
  'creator.challenge.not-complete': {
    message: 'This challenge is not complete yet.',
    hint: 'Go back and open it again to see what is left to do.',
  },
  'creator.challenge.already-claimed': {
    message: 'You have already claimed this reward.',
    hint: 'There is nothing more to do.',
  },

  // Grants
  'creator.grant.not-found': {
    message: 'This grant is no longer offered.',
    hint: 'Go back to see the others.',
  },
  'creator.grant.not-open': {
    message: 'This grant is not taking applications at the moment.',
    hint: 'Go back to see the ones that are.',
  },
  'creator.grant.not-eligible': {
    message: 'You cannot apply for this grant at the moment.',
    hint: 'See "Who can apply" on this page for what it asks.',
  },
  'creator.grant.field-required': {
    message: 'A question that needs an answer has none.',
    hint: 'The ones that do are marked *.',
  },
  'creator.grant.field-invalid': {
    message: 'One of your answers is not in the form its question asks for.',
    hint: 'Check the numbers, the choices and the longest answers, then submit again.',
  },
  'creator.grant.declaration-required': {
    message: 'Every declaration has to be accepted.',
    hint: 'They are under "Declarations", below the questions.',
  },
  'creator.grant.amount-out-of-range': {
    message: 'The amount is outside what this grant gives.',
    hint: 'What it gives is at the top of this page.',
  },
  'creator.grant.application.not-found': {
    message: 'We have no saved application from you for this grant.',
    hint: 'If you are applying now, press Save draft first, then Submit.',
  },
  'creator.grant.application.not-editable': {
    message: 'This application can no longer be changed.',
    hint: 'Go back and open it again to see where it is now.',
  },
  'creator.grant.application.invalid-transition': {
    message: 'This application has moved on since you opened this page.',
    hint: 'Go back and open it again to see where it is now.',
  },

  // The Academy. The underscore is the server's.
  'creator.course.not-found': {
    message: 'This course is no longer offered.',
    hint: 'Go back to see the others.',
  },
  'creator.lesson.not-found': {
    message: 'This lesson is no longer offered.',
    hint: 'Go back to see the others.',
  },
  'creator.lesson.quiz_required': {
    message: 'This lesson is finished by passing its quiz.',
    hint: 'Go back and open it again to take the quiz.',
  },
  'creator.quiz.not-found': {
    message: 'This quiz is no longer offered.',
    hint: 'Go back and open the lesson again to see it as it is now.',
  },
  'creator.quiz.retry-unavailable': {
    message: 'You cannot take this quiz again yet.',
    hint: 'There is a short wait between tries. Read the lesson again, then send your answers.',
  },
  'creator.quiz.answer-unknown': {
    message: 'One of your answers is no longer on this quiz.',
    hint: 'Go back and open the lesson again to see the questions as they are now.',
  },

  // An appeal. What stops an application has its words in `verification-application.ts`.
  'creator.verification.not-found': {
    message: 'You have not applied for creator verification.',
    hint: 'Go back and open this page again to apply.',
  },
  'creator.verification.cannot-appeal': {
    message: 'There is nothing to appeal at the moment.',
    hint: 'Go back and open this page again to see where your application is now.',
  },
  'creator.verification.invalid-transition': {
    message: 'This application has moved on since you opened this page.',
    hint: 'Go back and open it again to see where it is now.',
  },
};

/**
 * What is said when the code is not above, where the usual words are about payments or say more
 * than anybody knows. A 400 keeps the server's sentence, which is written for a person.
 */
const GENERAL_WORDS: Partial<Record<FinancialFailureKind, Words>> = {
  forbidden: {
    message: 'This is not available on your account at the moment.',
    hint: 'Your Trust Centre shows what is verified and where your account stands.',
    step: { label: 'Open Trust Centre', href: '/profile/trust-center' },
  },
  conflict: {
    message: 'This cannot be done at the moment.',
    hint: 'It may have changed since you opened this page. Go back and open it again to see.',
  },
  unavailable: {
    message: 'This is briefly unavailable.',
    hint: 'Try again in a few minutes.',
  },
};

/** Nobody checks on a creator's press afterwards. Its key, kept for ten minutes, is what makes a second one safe. */
const NO_ANSWER: Words = {
  message: 'No answer came back, so we cannot tell whether this went through.',
  hint: 'Check your connection, then try again in the next few minutes. It will not be done twice.',
};

function wordsFor({ code, kind, isIndeterminate }: FinancialError): Words | undefined {
  if (isIndeterminate && (kind === 'network' || kind === 'timeout')) return NO_ANSWER;
  return CREATOR_REFUSAL_WORDS[code ?? ''] ?? GENERAL_WORDS[kind];
}

/** `toFinancialError`, in words that are true of a creator's request. */
export function toCreatorError(cause: unknown, safety: RequestSafety): FinancialError {
  const error = toFinancialError(cause, safety);
  const { message, hint, step = null } = wordsFor(error) ?? error;
  return new FinancialError({ ...error, message, hint, step });
}
