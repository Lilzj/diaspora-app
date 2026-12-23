// ─────────────────────────────────────────────────────────────────────────────
// What the server refuses a creator with
//
// Until 24 Dec 2026 the simulated routes refused with codes of their own, such as
// `creator.reward.locked` and `creator.milestone.not_found`. The server has never sent one of
// them. So the tests passed while the pages had no words for anything that it does send.
//
// Each is under the server's own name for it in `CreatorErrors.cs`: the status, the code and the
// sentence. `creator-refusals-drift.test.ts` reads them there and fails when one no longer matches.
// ─────────────────────────────────────────────────────────────────────────────

import { CREATOR_VERIFICATION_REFUSALS } from './creator-verification';
import { platformProblem } from './platform-problem';

export const CREATOR_REFUSALS = {
  ...CREATOR_VERIFICATION_REFUSALS,

  // Whose account it is
  CreatorNotFound: [404, 'creator.profile.not-found', 'There is no such creator.'],
  CreatorSuspended: [403, 'creator.profile.suspended', 'Your creator account is suspended.'],

  // Rewards, milestones and the bonus
  RewardNotFound: [404, 'creator.reward.not-found', 'There is no such reward.'],
  RewardNotAvailable: [409, 'creator.reward.not-available', 'That reward is not available to you.'],
  RewardLimitReached: [409, 'creator.reward.limit-reached', 'You have redeemed that as many times as you can.'],
  RewardInsufficientPoints: [409, 'creator.reward.insufficient-points', 'That is more points than you have.'],
  MilestoneNotFound: [404, 'creator.milestone.not-found', 'There is no such milestone.'],
  MilestoneNotComplete: [409, 'creator.milestone.not-complete', 'That milestone is not complete yet.'],
  MilestoneAlreadyClaimed: [409, 'creator.milestone.already-claimed', 'You have already claimed that milestone.'],
  MilestoneExpired: [409, 'creator.milestone.expired', 'That milestone has expired.'],
  SignupBonusNotEligible: [
    409,
    'creator.signup-bonus.not-eligible',
    'This bonus is not available on your account.',
  ],

  // Challenges
  ChallengeNotFound: [404, 'creator.challenge.not-found', 'There is no such challenge.'],
  ChallengeNotOpen: [409, 'creator.challenge.not-open', 'That challenge is not open to join.'],
  ChallengeNotEligible: [409, 'creator.challenge.not-eligible', 'You are not eligible for that challenge.'],
  ChallengeNotJoined: [409, 'creator.challenge.not-joined', 'You have not joined that challenge.'],
  ChallengeNotComplete: [409, 'creator.challenge.not-complete', 'That challenge is not complete yet.'],
  ChallengeAlreadyClaimed: [409, 'creator.challenge.already-claimed', 'You have already claimed that challenge.'],

  // Grants
  GrantNotFound: [404, 'creator.grant.not-found', 'There is no such grant.'],
  GrantNotOpen: [409, 'creator.grant.not-open', 'That grant is not accepting applications.'],
  GrantNotEligible: [409, 'creator.grant.not-eligible', 'You are not eligible for that grant.'],
  GrantApplicationNotFound: [404, 'creator.grant.application.not-found', 'There is no such application.'],
  GrantApplicationNotEditable: [
    409,
    'creator.grant.application.not-editable',
    'This application can no longer be edited.',
  ],
  GrantApplicationInvalidTransition: [
    409,
    'creator.grant.application.invalid-transition',
    'That is not something this application can do from where it is.',
  ],
  GrantFieldRequired: [
    400,
    'creator.grant.field-required',
    "One of the form's required questions is unanswered.",
  ],
  GrantDeclarationRequired: [400, 'creator.grant.declaration-required', 'Every declaration has to be accepted.'],
  GrantAmountOutOfRange: [400, 'creator.grant.amount-out-of-range', 'That is outside what this grant awards.'],

  // The Academy. The one underscore is the server's.
  CourseNotFound: [404, 'creator.course.not-found', 'There is no such course.'],
  LessonNotFound: [404, 'creator.lesson.not-found', 'There is no such lesson.'],
  LessonQuizRequired: [409, 'creator.lesson.quiz_required', 'This lesson is finished by passing its quiz.'],
  QuizNotFound: [404, 'creator.quiz.not-found', 'There is no such quiz.'],
  QuizRetryNotAvailable: [409, 'creator.quiz.retry-unavailable', 'You cannot retake this quiz yet.'],
} as const;

/** That refusal, as the server sends it. */
export function refuseCreator(name: keyof typeof CREATOR_REFUSALS): [number, unknown] {
  const [status, code, sentence] = CREATOR_REFUSALS[name];
  return platformProblem(status, sentence, code);
}
