// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Financial status badge (Frontend Phase 5)
//
// One badge for every financial state on the platform. It takes a
// `StatusPresentation` rather than a raw string, so a screen cannot invent a
// label, and it always renders three things together: an icon, a word, and a
// colour. Any two of the three would be enough for most people; all three is
// what §28 requires, because the colour alone is invisible to a large minority
// and the icon alone is ambiguous.
//
// Drawn by `StatusPill` since Wave 2i, so a tone has the same colour here as in
// every other module (VI-064).
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import type { IconName } from '@/components/Icon';
import { Notice, type NoticeTone } from '@/components/Notice';
import { StatusPill } from '@/components/StatusPill';
import type { StatusPresentation, StatusTone } from '@/lib/domain/financial-status';

interface StatusBadgeProps {
  status: StatusPresentation;
  size?: 'sm' | 'md';
  /** Hides the icon where the row already carries one. Rare. */
  iconless?: boolean;
}

export function StatusBadge({ status, size = 'md', iconless = false }: StatusBadgeProps) {
  return (
    <StatusPill
      tone={status.tone}
      label={status.label}
      icon={iconless ? undefined : (status.icon as IconName)}
      size={size}
      // The presentation's `description` is a full sentence — "Paid. The payment
      // completed successfully." — which is what somebody who cannot see the
      // colour needs, rather than the single word the badge shows.
      accessibilityLabel={status.description}
    />
  );
}

/**
 * The notice a status reads as, by what it means. `pending` (under way),
 * `neutral` (the state something is simply in) and `brand` are information,
 * not warnings. Every tone is named, so a new one cannot fall through unread.
 */
export const STATUS_NOTICE_TONE: Record<StatusTone, NoticeTone> = {
  positive: 'success',
  pending: 'info',
  warning: 'warning',
  negative: 'error',
  neutral: 'info',
  brand: 'info',
};

/**
 * A larger, quieter variant for the top of a detail screen, where the status is
 * the headline rather than a chip in a list. The status's own icon stays: it
 * names the state (refunded, frozen, held) where the tone's icon could not.
 */
export function StatusBanner({
  status,
  detail,
}: {
  status: StatusPresentation;
  detail?: string | null;
}) {
  return (
    <Notice
      tone={STATUS_NOTICE_TONE[status.tone]}
      icon={status.icon as IconName}
      title={status.label}
      accessibilityLabel={detail ? `${status.description} ${detail}` : status.description}
    >
      {detail || null}
    </Notice>
  );
}
