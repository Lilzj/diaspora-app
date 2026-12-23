// ─────────────────────────────────────────────────────────────────────────────
// A creator's application to be verified, answered the way the server answers it
//
// Until 23 Dec 2026 both creator handlers took a submission in any state. The server takes one
// from a draft, or from an application it has asked more about, and refuses every other. So the
// page worked on fixtures while no creator could apply.
//
// The moves are copied from `CreatorVerificationTransitions.cs` and the refusals from
// `CreatorErrors.cs`. `creator-verification-drift.test.ts` reads both from the server's source and
// fails when a copy no longer matches. What each route does is from `VerificationHandlers.cs`.
// ─────────────────────────────────────────────────────────────────────────────

import type { AxiosRequestConfig } from 'axios';
import type {
  CREATOR_VERIFICATION_STATES,
  CreatorRequirement,
  CreatorVerification,
  CreatorVerificationEvidence,
} from '@/types/creator-economy';
import { isoDaysAgo, isoDaysAhead } from './creator-economy-data';
import { platformProblem } from './platform-problem';

type State = (typeof CREATOR_VERIFICATION_STATES)[number];

/** `axios-mock-adapter` wants a fixed-arity tuple, not a loose array. */
type Reply = [number, unknown];

/** Where an application may go from each state. */
export const CREATOR_VERIFICATION_MOVES: Record<State, readonly State[]> = {
  NotEligible: ['Eligible'],
  Eligible: ['Draft'],
  Draft: ['Submitted'],
  Submitted: ['UnderReview', 'MoreInformationRequired'],
  UnderReview: ['MoreInformationRequired', 'Approved', 'Rejected'],
  MoreInformationRequired: ['Draft', 'Submitted'],
  Approved: ['Expired'],
  Rejected: ['AppealPending'],
  AppealPending: ['Approved', 'Rejected'],
  Expired: ['Draft'],
  Suspended: ['Eligible'],
};

/** What the server refuses with, by its own names for them: the status, the code and the sentence. */
export const CREATOR_VERIFICATION_REFUSALS = {
  VerificationNotFound: [
    404,
    'creator.verification.not-found',
    'You have not started a creator verification application.',
  ],
  VerificationNotEligible: [
    409,
    'creator.verification.not-eligible',
    'You are not eligible for creator verification yet.',
  ],
  VerificationInvalidTransition: [
    409,
    'creator.verification.invalid-transition',
    'That is not something this application can do from where it is.',
  ],
  VerificationRequirementsUnmet: [
    409,
    'creator.verification.requirements-unmet',
    "Some of the programme's requirements are still outstanding.",
  ],
  VerificationCannotAppeal: [409, 'creator.verification.cannot-appeal', 'There is nothing to appeal.'],
} as const;

/** The states in which a reviewer has it. Handing it in again answers with where it is. */
const WITH_A_REVIEWER: readonly string[] = ['Submitted', 'UnderReview', 'AppealPending'];

/** What the programme asks for, all of it met. */
export const CREATOR_REQUIREMENTS: CreatorRequirement[] = [
  {
    key: 'identity-verified',
    label: 'Verify your identity',
    description:
      "The creator programme requires a verified identity. This is a separate step, run by the platform's Trust service.",
    isMet: true,
    // Into the real Trust flow. Never simulated. §8.
    actionRoute: '/verification/identity',
    actionLabel: 'Verify identity',
  },
  {
    key: 'publications',
    label: 'Publish three pieces of content',
    isMet: true,
    current: 11,
    target: 3,
    actionRoute: '/guide/create',
    actionLabel: 'Write a guide',
  },
  { key: 'followers', label: 'Reach ten followers', isMet: true, current: 48, target: 10 },
  { key: 'good-standing', label: 'Keep your account in good standing', isMet: true },
];

/** The same, two publications short. */
export const CREATOR_REQUIREMENTS_SHORT: CreatorRequirement[] = CREATOR_REQUIREMENTS.map((requirement) =>
  requirement.key === 'publications' ? { ...requirement, isMet: false, current: 1 } : requirement
);

const PORTFOLIO: CreatorVerificationEvidence = {
  evidenceId: 'evidence-1',
  kind: 'PortfolioLink',
  label: 'Community guide portfolio',
  status: 'Accepted',
  uploadedAt: isoDaysAgo(12),
};

const REVIEWED = { submittedAt: isoDaysAgo(12), reviewStartedAt: isoDaysAgo(10) };
const REFUSED = { ...REVIEWED, decidedAt: isoDaysAgo(8), decisionReason: 'Two of the guides copy another site.' };
const PRAISED = { decisionReason: 'Clear and useful guides.', evidence: [PORTFOLIO] };

/**
 * What the server has recorded by the time an application reaches each state.
 *
 * It keeps one row for each creator and clears little of it. An approval that ends loses only its
 * end date, so what is opened again from there still says when it was last sent, reviewed and
 * decided, and in what words.
 */
const RECORDED: Record<State, Partial<CreatorVerification>> = {
  NotEligible: { applicationId: null, requirements: CREATOR_REQUIREMENTS_SHORT },
  Eligible: { applicationId: null },
  Draft: {},
  Submitted: { submittedAt: isoDaysAgo(1) },
  UnderReview: REVIEWED,
  MoreInformationRequired: {
    ...REVIEWED,
    informationRequested: ['A link to three guides you have written.'],
    respondByAt: isoDaysAhead(6),
    evidence: [
      { ...PORTFOLIO, status: 'Rejected', rejectionReason: 'The link was not reachable when we checked it.' },
    ],
  },
  Approved: {
    ...PRAISED,
    submittedAt: isoDaysAgo(92),
    reviewStartedAt: isoDaysAgo(90),
    decidedAt: isoDaysAgo(84),
    expiresAt: isoDaysAhead(281),
  },
  Rejected: REFUSED,
  AppealPending: REFUSED,
  Expired: {
    ...PRAISED,
    submittedAt: isoDaysAgo(380),
    reviewStartedAt: isoDaysAgo(378),
    decidedAt: isoDaysAgo(372),
  },
  Suspended: { ...REVIEWED, decidedAt: isoDaysAgo(8), decisionReason: 'Paid reviews were not marked as paid.' },
};

/** What the server says about a creator whose application is in this state. */
export function creatorVerificationIn(state: State): CreatorVerification {
  return {
    applicationId: 'creator-verification-1',
    state,
    requirements: CREATOR_REQUIREMENTS,
    evidence: [],
    submittedAt: null,
    reviewStartedAt: null,
    decidedAt: null,
    expiresAt: null,
    decisionReason: null,
    informationRequested: null,
    canResubmit: CREATOR_VERIFICATION_MOVES[state].includes('Submitted'),
    canAppeal: state === 'Rejected',
    respondByAt: null,
    ...RECORDED[state],
  };
}

export type CreatorVerificationDesk = ReturnType<typeof creatorVerificationDesk>;

/** One creator's application, held the way the server holds it. */
export function creatorVerificationDesk(from: State = 'Approved') {
  let held = creatorVerificationIn(from);
  /** The key of the last submission taken. The server answers it again without acting on it. */
  let spentKey: unknown;

  const canGo = (to: State) => CREATOR_VERIFICATION_MOVES[held.state as State].includes(to);
  const isEverythingMet = () => held.requirements.every((requirement) => requirement.isMet);
  const answer = (status = 200): Reply => [status, { data: held }];

  function go(to: State, changes: Partial<CreatorVerification> = {}) {
    held = {
      ...held,
      ...changes,
      state: to,
      canResubmit: CREATOR_VERIFICATION_MOVES[to].includes('Submitted'),
      // Once. A refusal that answers an appeal is the last one.
      canAppeal: to === 'Rejected' && held.state !== 'AppealPending',
    };
  }

  function refuse(name: keyof typeof CREATOR_VERIFICATION_REFUSALS): Reply {
    const [status, code, detail] = CREATOR_VERIFICATION_REFUSALS[name];
    return platformProblem(status, detail, code);
  }

  return {
    get state() {
      return held.state;
    },

    /** `GET /creators/me/verification` */
    read: () => answer(),

    /** `POST /creators/me/verification` */
    open(): Reply {
      if (held.applicationId) {
        // One that is open is the answer to opening it, so that asking twice does no harm.
        if (canGo('Submitted')) return answer(201);
        if (held.state !== 'Expired') return refuse('VerificationInvalidTransition');
        go('Draft');
        return answer(201);
      }

      if (!isEverythingMet()) return refuse('VerificationNotEligible');
      go('Draft', { applicationId: 'creator-verification-1' });
      return answer(201);
    },

    /** `POST /creators/me/verification/submit`. What was acknowledged is recorded there, and never checked. */
    submit({ headers, data }: Pick<AxiosRequestConfig, 'headers' | 'data'>): Reply {
      const key = headers?.['Idempotency-Key'] ?? JSON.parse(data || '{}').idempotencyKey;

      if (key && key === spentKey) return answer();
      if (!held.applicationId) return refuse('VerificationNotFound');
      if (WITH_A_REVIEWER.includes(held.state)) return answer();
      if (!isEverythingMet()) return refuse('VerificationRequirementsUnmet');
      if (!canGo('Submitted')) return refuse('VerificationInvalidTransition');

      spentKey = key;
      go('Submitted', { submittedAt: new Date().toISOString(), respondByAt: null });
      return answer();
    },

    /** `POST /creators/me/verification/appeal` */
    appeal(): Reply {
      if (!held.applicationId) return refuse('VerificationNotFound');
      if (!held.canAppeal) return refuse('VerificationCannotAppeal');
      go('AppealPending');
      return answer();
    },

    /** A reviewer moves it on, with whatever that records. Any of them can be suspended. */
    review(to: State, changes: Partial<CreatorVerification> = {}) {
      if (to !== 'Suspended' && !canGo(to)) throw new Error(`An application cannot go from ${held.state} to ${to}.`);
      go(to, changes);
    },

    /** The creator meets something, or no longer does. The server looks again on every request. */
    setRequirements(requirements: CreatorRequirement[]) {
      held = { ...held, requirements };
      if (!held.applicationId) held = { ...held, state: isEverythingMet() ? 'Eligible' : 'NotEligible' };
    },
  };
}
