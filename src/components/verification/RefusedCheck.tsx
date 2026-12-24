import React from 'react';
import { router } from 'expo-router';
import { Notice } from '@/components/Notice';
import { latestVerificationOfType } from '@/lib/api/trust-api';
import type { VerificationStatus, VerificationType, WireVerification } from '@/types/trust';
import { FORMS, type VerificationForm } from './ReviewerRequests';
import { REVIEWER_SAYS } from './WhatIsMissingNotice';

/** The decisions against a check. Part of an approval is one of them, because it gives the member nothing. */
const REFUSALS: readonly VerificationStatus[] = ['Rejected', 'Revoked', 'PartiallyApproved'];

/** The kinds that do not read as the server writes them. */
const KIND_WORDS: Partial<Record<VerificationType, string>> = {
  Organization: 'Organisation',
  CommunityGuide: 'Community guide',
};

/** A check by the name of its row in the Trust Centre, or by its kind when it has no row there. */
export function checkName(type: VerificationType): string {
  return FORMS.find((check) => check.type === type)?.name ?? `${KIND_WORDS[type] ?? type} verification`;
}

/**
 * The member's own checks that were turned down, 23 Dec 2026, each with the form that sends it again.
 *
 * Only the check says so. The account goes back to limited access, which is also how it reads before anything was sent.
 */
export function refusedChecks(
  verifications: readonly WireVerification[]
): { check: WireVerification; form: VerificationForm }[] {
  return FORMS.flatMap(({ type, form }) => {
    const check = latestVerificationOfType(verifications, type);
    return check && REFUSALS.includes(check.status) ? [{ check, form }] : [];
  });
}

/**
 * The checks that the member can appeal about, as the server says.
 *
 * Sending one of the member's own checks again takes the place of the last one, so only the latest of a kind is offered.
 * The other kinds are about a business or an organisation. A member may have several of those, and each has its own check.
 */
export function appealableChecks(verifications: readonly WireVerification[]): WireVerification[] {
  return verifications.filter(
    (check) =>
      check.canAppeal &&
      (!FORMS.some(({ type }) => type === check.type) || latestVerificationOfType(verifications, check.type) === check)
  );
}

/** One decision against a check: which check, and why, in the reviewer's words. With its form, also the two ways on. */
export function RefusedCheck({
  check,
  form,
  className,
}: {
  check: WireVerification;
  form?: VerificationForm;
  className?: string;
}) {
  const name = checkName(check.type);
  const says = REVIEWER_SAYS[check.status];

  const sendAgain = form && { label: 'Send it again', accessibilityHint: name, onPress: () => router.push(form) };
  // The form opens on this check, because its reference is nowhere to be read.
  const appeal = {
    label: 'Appeal',
    accessibilityHint: name,
    onPress: () =>
      router.push({ pathname: '/profile/appeals', params: { type: 'Verification', targetId: check.verificationId } }),
  };

  return (
    <Notice
      tone={says?.tone}
      title={says?.title}
      actions={sendAgain && (check.canAppeal ? [sendAgain, appeal] : [sendAgain])}
      className={className}
    >
      {`${name}: ${check.rejectionReasonDetails ?? 'No reason was recorded.'}`}
    </Notice>
  );
}
