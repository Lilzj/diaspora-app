// Another member's trust level, where you are about to deal with them (Phase 11).
//
// The platform publishes every member's trust level (`GET /trust/profiles/{id}`),
// but no screen showed another member's, so "check their trust level before you
// pay" had nothing to check. A low level is named, not hidden: a warning, where a
// settled member's level is only information.

import React from 'react';

import { Notice } from '@/components/Notice';
import { usePublicTrustProfile } from '@/hooks/trust';
import { TRUST_TIER_LABEL, isLowTrust } from '@/lib/domain/trading-safety';

const LOW_TRUST_ADVICE = 'This member is still building trust. Meet in public and avoid paying in advance.';

function sinceYear(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const year = new Date(iso).getFullYear();
  return Number.isNaN(year) ? null : String(year);
}

export function MemberTrustLine({ userId }: { userId: string | null | undefined }) {
  const { profile } = usePublicTrustProfile(userId ?? null);
  if (!profile) return null;

  const low = isLowTrust(profile.trustLevel);
  const since = sinceYear(profile.memberSince);
  const label = TRUST_TIER_LABEL[profile.trustLevel] ?? profile.trustLevel;
  const verified = profile.isVerifiedMember;

  // Spoken as sentences, and with everything shown: the label used to stop at the year, so a
  // screen reader never heard "Verified" or the advice to a member dealing with a new one.
  const spoken = [`Trust level: ${label}.`, verified && 'Verified.', since && `Member since ${since}.`];
  if (low) spoken.push(LOW_TRUST_ADVICE);

  return (
    <Notice
      tone={low ? 'warning' : 'info'}
      title={`Trust level: ${label}${verified ? ' · Verified' : ''}${since ? ` · Member since ${since}` : ''}`}
      compact
      className="mt-3"
      accessibilityLabel={spoken.filter(Boolean).join(' ')}
      testID="member-trust-line"
    >
      {low ? LOW_TRUST_ADVICE : null}
    </Notice>
  );
}
