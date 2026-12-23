// ─────────────────────────────────────────────────────────────────────────────
// Applying for creator verification: two calls, and what became of them — 23 Dec 2026
//
// `POST /creators/me/verification` opens an application, or opens one again after an approval has
// ended. `POST /creators/me/verification/submit` hands it in, and is refused when none is open. The
// page made only the second, so nobody could apply. Homes and items for sale went wrong the same
// way: `createAndPublishListing` in `lib/api/housing-listings-api.ts`.
//
// Only the second call puts anything in front of a reviewer. When the first one fails, nothing was
// sent, whether or not an answer came back. When nobody answers the second, it may have been taken,
// and the server is asked what it holds before anything is said about it.
// ─────────────────────────────────────────────────────────────────────────────

import { acquireIdempotencyKey, releaseIdempotencyKey, type OperationScope } from '../domain/idempotency';
import { toFinancialError, type FinancialError } from '../transport/financial-errors';
import { fetchCreatorVerification, startCreatorVerification, submitCreatorVerification } from './certified-client';
import type { CreatorVerification } from '@/types/creator-economy';

const SUBMISSION: OperationScope = { operation: 'creator-verification-submit', subject: 'me' };

/** What became of an application. `verification` is the last the server said of it. */
export type ApplicationOutcome =
  /** The server has it. The only outcome that may be called sent. */
  | { kind: 'sent'; verification: CreatorVerification }
  /** The server does not have it. Applying again carries on from `verification`. */
  | { kind: 'not-sent'; verification: CreatorVerification; reason?: FinancialError }
  /** No answer came, nor one about where it is now. Applying again cannot send two. */
  | { kind: 'unknown'; verification: CreatorVerification };

/** There is no application, or its approval has ended. Either is opened before it is handed in. */
export const mustOpen = ({ state }: CreatorVerification) => state === 'Eligible' || state === 'Expired';

/**
 * Whether the creator can apply from here. Once an application is open, that is the server's answer.
 *
 * The page kept its own list of states, with `Rejected` in it, and offered "Resubmit" where the
 * server takes an appeal and nothing else.
 */
export const canApply = (verification: CreatorVerification) => mustOpen(verification) || verification.canResubmit;

/** The server dates each submission it takes, so a later date than before is the proof that one went. */
const sentAt = ({ submittedAt }: CreatorVerification) => Date.parse(submittedAt ?? '') || 0;

/** Opens the application if it has to be opened, and hands it in. */
export async function applyForCreatorVerification(
  held: CreatorVerification,
  acknowledgedRequirements: string[]
): Promise<ApplicationOutcome> {
  const hasGone = (now: CreatorVerification) => sentAt(now) > sentAt(held);
  let application = held;
  let isSubmitting = false;

  try {
    if (mustOpen(held)) application = await startCreatorVerification();

    // Kept until the server answers, so that a submission whose answer was lost is not made twice.
    const idempotencyKey = await acquireIdempotencyKey(SUBMISSION);
    isSubmitting = true;
    const verification = await submitCreatorVerification({
      acknowledgedRequirements,
      evidenceIds: application.evidence.map((item) => item.evidenceId),
      idempotencyKey,
    });
    await releaseIdempotencyKey(SUBMISSION);

    // The server may only have repeated its answer to an earlier submission made with this key. It
    // took nothing then, and the next press has a new key.
    return { kind: hasGone(verification) ? 'sent' : 'not-sent', verification };
  } catch (cause) {
    const reason = toFinancialError(cause, 'mutating');
    const now = await fetchCreatorVerification().catch(() => null);

    if (now && hasGone(now)) {
      await releaseIdempotencyKey(SUBMISSION);
      return { kind: 'sent', verification: now };
    }
    if (!now && isSubmitting && reason.isIndeterminate) return { kind: 'unknown', verification: application };
    return { kind: 'not-sent', verification: now ?? application, reason };
  }
}

/**
 * What to say about an application that did not go, or may not have. Nothing when it went, nor once
 * the page shows it somewhere else (`now`): the page then says where it is by itself.
 *
 * In this page's own words. `FinancialErrorInline` calls every 409 "already handled", and the
 * refusals here are 409s. It answers a 403 with payments, and a lost answer with a check that
 * nobody makes.
 */
export function describeUnsent(
  outcome: ApplicationOutcome,
  now: CreatorVerification
): { tone: 'error' | 'warning'; title: string; message: string } | null {
  switch (outcome.kind) {
    case 'sent':
      return null;
    case 'not-sent':
      if (now.state !== outcome.verification.state) return null;
      return { tone: 'error', title: 'Your application was not sent', message: whyNotSent(outcome.reason) };
    case 'unknown':
      if (!canApply(now)) return null;
      return {
        tone: 'warning',
        title: 'Your application may not have been sent',
        message: 'We could not confirm it. Check your connection, then send it again. It cannot be sent twice.',
      };
  }
}

function whyNotSent(reason?: FinancialError): string {
  if (
    reason?.code === 'creator.verification.not-eligible' ||
    reason?.code === 'creator.verification.requirements-unmet'
  ) {
    return 'One of the requirements is no longer met. The list shows which.';
  }

  switch (reason?.kind) {
    case 'network':
    case 'timeout':
      return 'No answer came back. Check your connection and try again.';
    case 'conflict':
    case 'notFound':
      return 'It has changed since you opened this page. This is where it is now.';
    case 'forbidden':
      return 'Your account cannot apply at the moment.';
    case 'rateLimited':
      return 'That was too many tries in a short time. Wait a moment and try again.';
    default:
      return 'Something went wrong on our side. Try again in a moment.';
  }
}
