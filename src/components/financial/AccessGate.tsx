// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Financial access gate (Frontend Phase 5)
//
// Renders the reason a financial surface is closed, and what to do about it.
//
// Distinct from the app's existing `FeatureGate`, which treats every non-
// verified state as one thing and offers one button. B15's ladder has more
// shape than that, and the differences matter to the person reading:
//
//   not signed in            → sign in
//   onboarding incomplete    → finish setting up
//   verification pending     → nothing to do; it is with the Trust Engine
//   verification not started → start it
//   account restricted       → reading still works; payments are paused
//
// The fourth and fifth are the ones a single gate gets wrong. Telling somebody
// whose verification is already under review to "start verification" is telling
// them to do something they have done, and telling a restricted member to
// verify is telling them the wrong story entirely.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { router } from 'expo-router';
import { EmptyState } from '@/components/EmptyState';
import { Notice } from '@/components/Notice';
import type { AccessRefusal } from '@/lib/domain/financial-access';
import type { IconName } from '@/components/Icon';

const ICONS: Record<string, IconName> = {
  signedOut: 'log-in-outline',
  restricted: 'shield-outline',
  unverified: 'shield-checkmark-outline',
  pendingVerification: 'hourglass-outline',
  onboarding: 'person-add-outline',
};

/** The wallet's own words. A gate over something else gives `headings`. */
const HEADINGS: Record<string, string> = {
  signedOut: 'Sign in to see your wallet',
  restricted: 'Payments are paused',
  unverified: 'Verify to use your wallet',
  pendingVerification: 'Verification in progress',
  onboarding: 'Finish setting up your account',
};

function actionFor(refusal: Extract<AccessRefusal, { allowed: false }>): { label: string; onPress: () => void } | null {
  // `pendingVerification` is the one refusal with no `action` member at all —
  // there is nothing the member can usefully do — so the field is read
  // defensively rather than the union widened to carry an absent case.
  const action = 'action' in refusal ? refusal.action : undefined;

  switch (action) {
    case 'signIn':
      return { label: 'Sign in', onPress: () => router.replace('/(auth)/login') };
    case 'verify':
      return { label: 'Start verification', onPress: () => router.push('/verification/diaspora') };
    case 'appeal':
      return { label: 'Trust centre', onPress: () => router.push('/profile/trust-center') };
    default:
      // `pendingVerification` deliberately has no action. There is nothing the
      // member can usefully do, and a button would imply otherwise.
      return null;
  }
}

export function AccessGate({
  refusal,
  compact = false,
  headings,
}: {
  refusal: AccessRefusal;
  compact?: boolean;
  /** In place of the wallet's words, for the reasons whose heading speaks of it. */
  headings?: Record<string, string>;
}) {
  if (refusal.allowed) return null;

  const action = actionFor(refusal);
  const icon = ICONS[refusal.reason] ?? 'lock-closed-outline';
  const heading = headings?.[refusal.reason] ?? HEADINGS[refusal.reason] ?? 'Not available';

  // Inline, above a screen that still works. The icon names the reason (sign in,
  // verification, a lock), so it replaces the tone's.
  if (compact) {
    return (
      <Notice
        tone="info"
        icon={icon}
        title={heading}
        accessibilityLabel={`${heading}. ${refusal.message}`}
        actions={action ? [action] : undefined}
      >
        {refusal.message}
      </Notice>
    );
  }

  // The whole screen: the gate is all it shows, so its one step (sign in,
  // start verification, the Trust centre) is the screen's primary action (OD-2).
  return (
    <EmptyState
      layout="screen"
      icon={icon}
      title={heading}
      message={refusal.message}
      actions={[action && { ...action, primary: true }]}
    />
  );
}
