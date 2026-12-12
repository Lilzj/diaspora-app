import React from 'react';
import { ContentStatus } from '@/types/creator';
import { StatusPill, type StatusTone } from '@/components/StatusPill';

interface StatusBadgeProps {
  status: ContentStatus | string;
  size?: 'sm' | 'md' | 'lg';
}

/**
 * A content status's tone, by what it means (`lib/domain/status-tone.ts`).
 *
 * A server word the workspace does not map arrives as itself, so the match
 * ignores case and spacing: "In review" and "InReview" are one status.
 */
function toneFor(status: string): StatusTone {
  switch (status.toLowerCase().replace(/[\s_-]/g, '')) {
    // Live, or done and it went well.
    case 'available':
    case 'open':
    case 'published':
    case 'live':
    case 'pinned':
    case 'sold':
    case 'rented':
    case 'filled':
    case 'completed':
      return 'positive';

    // Not decided yet.
    case 'reserved':
    case 'interviewing':
    case 'upcoming':
    case 'scheduled':
    case 'inreview':
    case 'pendingreview':
      return 'pending';

    // Needs the member's attention.
    case 'expiring':
    case 'expiringsoon':
    case 'needsattention':
      return 'warning';

    case 'rejected':
    case 'failed':
      return 'negative';

    // Draft, Paused, Temporarily Closed, Holiday Mode, Unavailable, Closed,
    // Expired, Cancelled, Hidden, Archived, Deleted: a fact with no verdict.
    default:
      return 'neutral';
  }
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'md' }) => (
  // Its one caller is a content card, already one element: not a second stop.
  <StatusPill label={status} tone={toneFor(status)} size={size === 'sm' ? 'sm' : 'md'} accessible={false} />
);
