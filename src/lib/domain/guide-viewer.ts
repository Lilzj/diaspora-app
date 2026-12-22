// ─────────────────────────────────────────────────────────────────────────────
// The reader's own state on a guide, and what they are told of the check on it
//
// The guide read carries `viewer` (since 4 Nov 2026): whether the signed-in
// reader saved the guide and how they voted. The save button used to send
// `saved: true` on every tap and draw a fixed "Save guide", so saving changed
// nothing a member could see (UAT, 3 Nov 2026). It now draws the server's
// answer, and a second tap removes the save.
// ─────────────────────────────────────────────────────────────────────────────

import type { IconName } from '@/components/Icon';
import type {
  GuideResponse,
  GuideTrustMarkResponse,
  GuideVerificationState,
  GuideViewerResponse,
} from '@/types/guides';

export interface GuideViewerState {
  isSaved: boolean;
  vote: GuideViewerResponse['vote'];
}

/** The reader's state, or "not saved, no vote" when signed out or not sent. */
export function viewerStateOf(guide: Pick<GuideResponse, 'viewer'> | null | undefined): GuideViewerState {
  const viewer = guide?.viewer;
  return { isSaved: viewer?.isSaved === true, vote: viewer?.vote ?? null };
}

export interface SaveControl {
  label: string;
  /** For `Icon`: filled once saved, outlined before. A name inside a `Text` prints as a word. */
  iconName: IconName;
  /** What a tap asks for: the opposite of the current state. */
  nextSaved: boolean;
}

export function saveControlFor(state: GuideViewerState, isPending: boolean): SaveControl {
  if (state.isSaved) {
    return { label: isPending ? 'Removing…' : 'Saved', iconName: 'bookmark', nextSaved: false };
  }
  return { label: isPending ? 'Saving…' : 'Save guide', iconName: 'bookmark-outline', nextSaved: true };
}

/** `Revoked` is a check that was taken back and one that ran out alike. */
const TOLD_TO_THE_AUTHOR: Partial<Record<GuideVerificationState, string>> = {
  Pending: 'Under review',
  Revoked: 'No longer verified',
};

/**
 * How the check on a guide stands, in words, or null when there is nothing to say.
 *
 * Every reader is told of a check that stands, by its badge when Trust named one. One that is
 * open, or was granted and no longer stands, is between the author and the safety team, so only
 * the author is told. The page drew the server's own word to everybody, "NONE" on a guide nobody
 * had checked (22 Dec 2026).
 */
export function checkWordsFor(
  mark: Pick<GuideTrustMarkResponse, 'state' | 'badge'>,
  isAuthor: boolean
): string | null {
  if (mark.state === 'Verified') return mark.badge ?? 'Verified';
  return (isAuthor && TOLD_TO_THE_AUTHOR[mark.state]) || null;
}
