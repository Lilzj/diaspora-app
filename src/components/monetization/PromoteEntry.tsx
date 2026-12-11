// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Contextual promote entry (Frontend Phase 6)
//
// §23: contextual entry points where the UX genuinely needs them, without
// duplicating the feature into another navigation tree. A vertical screen drops
// this in and gets the whole promotion surface — the offer, the running state,
// the countdown — without importing anything from the financial layer or
// knowing that placements exist.
//
// It renders three different things depending on what the certified
// `GET /placements/{subjectType}/{subjectId}` says, and nothing at all for
// somebody who does not own the thing:
//
//   Not promoted → the offer.
//   Promoted, comfortably → a quiet confirmation with the days left.
//   Promoted, about to lapse → the warning, with the extend action.
//
// It renders nothing while loading rather than a skeleton: this sits inside
// somebody else's screen, and a placeholder that appears and vanishes is worse
// than a section that simply arrives.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { router } from 'expo-router';
import { ListGroup, ListRow } from '@/components/ListRow';
import { StatusPill } from '@/components/StatusPill';
import { useSubjectPromotion } from '@/hooks/monetization';
import { describePlacementKind } from '@/lib/domain/monetization-catalog';
import { PROMOTION_TARGETS, type PromotionTargetKey } from '@/types/monetization';

export interface PromoteEntryProps {
  /** Which vertical this is. Decides the verb, the noun and the wire subject type. */
  target: PromotionTargetKey;
  subjectId: string | undefined;
  /** The subject's own title, carried into the promote flow for the review step. */
  title?: string;
  /**
   * Whether the viewer owns the thing.
   *
   * Required and not inferred: only the vertical knows, and a promote button
   * shown to somebody else's listing would be an invitation to pay to promote a
   * stranger's item.
   */
  isOwner: boolean;
}

export function PromoteEntry({ target: targetKey, subjectId, title, isOwner }: PromoteEntryProps) {
  const target = PROMOTION_TARGETS[targetKey];

  const promotion = useSubjectPromotion(isOwner ? target : null, subjectId);

  if (!isOwner || !subjectId || promotion.isLoading) return null;

  const open = () =>
    router.push({
      pathname: '/monetization/promote',
      params: { subjectType: String(target.subjectType), subjectId, ...(title ? { title } : {}) },
    });

  // ── Already promoted ───────────────────────────────────────────────────────
  if (promotion.active) {
    const kind = describePlacementKind(promotion.active.kind);
    const days = promotion.daysRemaining;

    const timing =
      days === null
        ? 'It has no end date.'
        : days <= 0
          ? 'It ends today.'
          : `${days} ${days === 1 ? 'day' : 'days'} left.`;

    // Promoted or ending soon is said by the icon and the pill's word, not by a tinted card.
    return (
      <ListGroup>
        <ListRow
          icon={promotion.isExpiringSoon ? 'alarm-outline' : 'checkmark-circle'}
          title={`${kind.label} · ${timing}`}
          trailing={
            <StatusPill
              tone={promotion.isExpiringSoon ? 'warning' : 'positive'}
              label={promotion.isExpiringSoon ? 'Ending soon' : 'Promoted'}
              size="sm"
              accessible={false}
            />
          }
          onPress={() => router.push(`/monetization/promotions/${promotion.active!.placementId}`)}
          accessibilityLabel={`This ${target.noun} is promoted. ${kind.label}. ${timing} Tap to manage the promotion.`}
        />
      </ListGroup>
    );
  }

  // ── Not promoted ───────────────────────────────────────────────────────────
  return (
    <ListGroup>
      <ListRow
        icon="trending-up-outline"
        title={`${target.verb} this ${target.noun}`}
        subtitle={target.benefit}
        onPress={open}
        accessibilityLabel={`${target.verb} this ${target.noun}. ${target.benefit}`}
        accessibilityHint="Opens the promotion options with prices."
      />
    </ListGroup>
  );
}
