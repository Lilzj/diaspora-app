import { refusalReason } from '@/lib/api/community-life-api';
import { FinancialError } from '@/lib/transport/financial-errors';
import type { AlertOptions } from '@/providers/notification-provider';

/**
 * What to tell an organiser when calling off a series, or one date of it, did not come back as done.
 *
 * Only an answer that says no means that nothing happened. With no answer, or one that says the
 * server failed, it may have gone through.
 */
export function notCancelled(thing: 'series' | 'date', cause: unknown): AlertOptions {
  const isRefused = cause instanceof FinancialError && cause.httpStatus !== undefined && !cause.isIndeterminate;

  if (!isRefused) {
    return {
      type: 'warning',
      title: `We cannot tell whether the ${thing} was cancelled`,
      message: `No answer came back. Check your connection, then open the ${thing} again to see.`,
    };
  }

  return {
    type: 'error',
    title: `The ${thing} was not cancelled`,
    message: refusalReason(cause) ?? 'Nothing has changed, and nobody has been told. Try again in a moment.',
  };
}
