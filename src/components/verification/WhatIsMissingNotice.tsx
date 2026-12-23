import React from 'react';
import { Notice, NoticeText } from '@/components/Notice';
import type { VerificationStatus, WireVerification } from '@/types/trust';

/** The titles are the ones on the server's own notices, so that the member knows them again. */
export const REVIEWER_ASKS = 'Your verification needs something more';

const SAYS: Partial<Record<VerificationStatus, { title: string; next: string }>> = {
  NeedMoreInfo: {
    title: REVIEWER_ASKS,
    next: 'Fill in the form again, with what is missing. The reviewer keeps what you sent before.',
  },
  PartiallyApproved: {
    title: 'Part of your verification was approved',
    next: 'Nothing changes until the rest is approved. Send your documents again, with what is missing.',
  },
};

/**
 * Above a verification form, when the reviewer of the last one cannot approve it as it is: what is still missing, in
 * the reviewer's words. Without this the form would open as if nothing had been sent.
 *
 * A reviewer who asks for more has not decided yet, and the form is the answer (23 Dec 2026). Part of an approval is a
 * decision, and gives the member nothing until the rest is approved, so the form starts another check.
 */
export function WhatIsMissingNotice({ check }: { check: WireVerification | null }) {
  const says = check ? SAYS[check.status] : undefined;
  if (!check || !says) return null;

  return (
    <Notice tone="warning" title={says.title} className="mb-6">
      {check.rejectionReasonDetails ? <NoticeText className="mb-1">{check.rejectionReasonDetails}</NoticeText> : null}
      <NoticeText>{says.next}</NoticeText>
    </Notice>
  );
}
