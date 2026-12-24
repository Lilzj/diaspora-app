import React from 'react';
import { Notice, NoticeText, type NoticeTone } from '@/components/Notice';
import type { VerificationStatus, WireVerification } from '@/types/trust';

export const REVIEWER_ASKS = 'Your verification needs something more';

/**
 * What a reviewer answers when a check cannot be approved as it is, and what the member can do with the form. The titles
 * are the ones on the server's own notices, so that the member knows them again.
 */
export const REVIEWER_SAYS: Partial<Record<VerificationStatus, { tone: NoticeTone; title: string; next: string }>> = {
  NeedMoreInfo: {
    tone: 'warning',
    title: REVIEWER_ASKS,
    next: 'Fill in the form again, with what is missing. The reviewer keeps what you sent before.',
  },
  PartiallyApproved: {
    tone: 'warning',
    title: 'Part of your verification was approved',
    next: 'Nothing changes until the rest is approved. Send your documents again, with what is missing.',
  },
  Rejected: {
    tone: 'error',
    title: 'Verification could not be approved',
    next: 'Put this right and send your documents again. If you think the decision is wrong, you can appeal it in the Trust Centre.',
  },
  Revoked: {
    tone: 'error',
    title: 'A verification was withdrawn',
    next: 'You can send your documents again. If you think the decision is wrong, you can appeal it in the Trust Centre.',
  },
};

/**
 * Above a verification form, when the reviewer of the last one did not approve it: why, or what is still missing, in the
 * reviewer's words. Without this the form would open as if nothing had been sent.
 *
 * A reviewer who asks for more has not decided yet, and the form is the answer (23 Dec 2026). A refusal is a decision, and
 * so is part of an approval, which gives the member nothing until the rest is approved: there the form starts another check.
 */
export function WhatIsMissingNotice({ check }: { check: WireVerification | null }) {
  const says = check ? REVIEWER_SAYS[check.status] : undefined;
  if (!check || !says) return null;

  return (
    <Notice tone={says.tone} title={says.title} className="mb-6">
      {check.rejectionReasonDetails ? <NoticeText className="mb-1">{check.rejectionReasonDetails}</NoticeText> : null}
      <NoticeText>{says.next}</NoticeText>
    </Notice>
  );
}
