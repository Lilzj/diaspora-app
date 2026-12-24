import React from 'react';
import { AccessGate } from '@/components/financial';
import type { AccessRefusal } from '@/lib/domain/financial-access';

/** For the three reasons whose usual heading speaks of the wallet, or of payments. */
const HEADINGS = {
  signedOut: 'You are not signed in',
  restricted: 'Not available for now',
  unverified: 'Verify your account first',
};

/**
 * Why somebody's account does not let them do something in community life, and what to do about it.
 *
 * It is the wallet's gate with other headings. Until 24 Dec 2026 it was that gate as it is, so a form
 * for an event said "Verify to use your wallet".
 */
export function CommunityGate({ refusal, compact = false }: { refusal: AccessRefusal; compact?: boolean }) {
  return <AccessGate refusal={refusal} compact={compact} headings={HEADINGS} />;
}
