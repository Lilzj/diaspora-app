import React from 'react';
import { Notice, NoticeText } from '@/components/Notice';
import type { WireVerification } from '@/types/trust';

/**
 * Above a verification form, when a reviewer approved only part of the last one: what is still
 * missing, in the reviewer's words.
 *
 * Part of an approval gives the member nothing until the rest is approved (23 Dec 2026), so the
 * form opens again. Without this it would open as if nothing had been sent. The title is the one on
 * the server's own notice.
 */
export function ApprovedInPartNotice({ check }: { check: WireVerification | null }) {
  if (check?.status !== 'PartiallyApproved') return null;

  return (
    <Notice tone="warning" title="Part of your verification was approved" className="w-full mb-6">
      {check.rejectionReasonDetails ? <NoticeText className="mb-1">{check.rejectionReasonDetails}</NoticeText> : null}
      <NoticeText>
        Nothing changes until the rest is approved. Send your documents again, with what is missing.
      </NoticeText>
    </Notice>
  );
}
