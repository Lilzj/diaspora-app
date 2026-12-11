// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Paid-placement disclosure (Frontend Phase 5)
//
// Labels a listing whose position was paid for.
//
// This closes **DEBT-071**, recorded in PSR-1.1's frontend readiness report:
// *"a platform that takes money for placement and does not label it is a
// decision somebody should make on purpose rather than by omission."*
//
// The data has been on the wire since B15: `GET /placements/{subjectType}/
// {subjectId}` answers "is this paid for, and until when" without the asking
// surface knowing that money exists, and the recommendation engine carries a
// `Promoted` reason code distinct from `HighlyRated` — precisely so that *"did
// this rank because it is good or because it was paid for"* stays answerable.
//
// The badge says "Promoted" rather than "Featured" on purpose. `isFeatured`
// already exists on four client types and means something else entirely: a
// moderator's editorial decision, or a reputation level's earned benefit.
// Reusing the word would merge two things the whole placement design keeps
// apart.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { StatusPill } from '@/components/StatusPill';
import { useSubjectPlacements } from '@/hooks/financial';
import type { MonetizationSubjectType } from '@/types/financial';

interface PromotedBadgeProps {
  subjectType: MonetizationSubjectType;
  subjectId: string;
  size?: 'sm' | 'md';
}

/**
 * Renders nothing unless the subject genuinely has an active paid placement.
 *
 * The query is cached for five minutes and shared across every card showing
 * the same subject, so a list of twenty listings does not make twenty requests
 * for the same answer.
 */
export function PromotedBadge({ subjectType, subjectId, size = 'sm' }: PromotedBadgeProps) {
  const { data } = useSubjectPlacements(subjectType, subjectId);

  const active = data?.find((placement) => placement.isActive);
  if (!active) return null;

  return (
    <StatusPill
      tone="brand"
      label="Promoted"
      icon="megaphone-outline"
      size={size}
      // Spelled out for a screen reader: "Promoted" alone is a word somebody
      // could read as praise rather than as a disclosure.
      accessibilityLabel="Promoted. The owner paid for this to appear higher."
    />
  );
}
