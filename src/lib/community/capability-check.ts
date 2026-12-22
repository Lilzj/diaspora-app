// ─────────────────────────────────────────────────────────────────────────────
// When a community screen may say "Not available to you" — 20 Dec 2026
//
// Three screens gate on the member's capability set in a community: closing it,
// its member list and its moderation queue. Each drew the refusal whenever the
// set did not say yes, and a set that was never read does not say yes either.
// So a dropped connection told an owner they could not close their own
// community, and the moderation queue said "Not available to you" on every
// visit until the community had been read, because the capability read waits
// for the community's id (`docs/audits/held-reads-audit.md`, a local file).
//
// One function, so the three are right together, in the way `closure.ts` keeps
// the two screens that count the thirty days together:
//
//   * a refusal is an answer: the set was read and says no, or a read was
//     refused with a 403;
//   * gone is a 404 or a 410;
//   * any other failure could not check, and the screen says so with Try again;
//   * until there is an answer the screen is loading, a read held while the app
//     believes it is offline included: React Query sends it when the connection
//     comes back.
// ─────────────────────────────────────────────────────────────────────────────

import type { CommunityUnavailableReason } from '@/types/community-directory';

/** A read as React Query reports it: enough to tell an answer from a failure and from a wait. */
export interface CapabilityRead {
  data: unknown;
  isError: boolean;
  error: unknown;
  fetchStatus: 'fetching' | 'paused' | 'idle';
}

/** `answered`, or the panel a screen draws instead of deciding. */
export type CapabilityCheck =
  | 'answered'
  | Extract<CommunityUnavailableReason, 'loading' | 'error' | 'forbidden' | 'not-found'>;

/** What a failed read established: that the thing is gone, that it was refused, or nothing. */
function failureOf(error: unknown): CapabilityCheck {
  const { kind, httpStatus } = (error ?? {}) as { kind?: string; httpStatus?: number };
  if (kind === 'notFound' || httpStatus === 404 || httpStatus === 410) return 'not-found';
  if (kind === 'forbidden' || httpStatus === 403) return 'forbidden';
  return 'error';
}

/** Whether a read failed and settled nothing. A refusal is an answer, and so is "not there". */
export function isUnanswered(read: Pick<CapabilityRead, 'data' | 'isError' | 'error'>): boolean {
  return read.data === undefined && read.isError && failureOf(read.error) === 'error';
}

/**
 * Whether the member's capabilities in a community are known yet.
 *
 * `answered` means the capability set was read, and the screen decides from it.
 * Anything else is the `CommunityUnavailablePanel` reason to draw in its place.
 */
export function capabilityCheck(community: CapabilityRead, capabilities: CapabilityRead): CapabilityCheck {
  if (community.data === undefined) return community.isError ? failureOf(community.error) : 'loading';
  if (capabilities.data !== undefined) return 'answered';
  if (capabilities.isError) return failureOf(capabilities.error);
  // Never asked, with the community read: the hook asks only for a signed-in
  // member, and somebody signed out holds nothing here.
  return capabilities.fetchStatus === 'idle' ? 'forbidden' : 'loading';
}
