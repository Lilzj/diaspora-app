// ─────────────────────────────────────────────────────────────────────────────
// What the Diaspora verification wizard shows before it knows what was sent.
//
// The wizard reads `GET /trust/verifications` first, so a member whose documents
// are with a reviewer, or already approved, is not handed an empty form again.
// A read that failed, or was held offline, has no verifications in it, and the
// wizard took that for "nothing sent" and opened at "Step 1 of 5" (held-reads
// audit, 7 Dec 2026). Until the read answers, this stands in for the form: a
// spinner while it is in flight or held, and the failure, with a way to ask
// again, once it has failed.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState } from '@/components/EmptyState';
import { ListLoading } from '@/components/ListState';
import { ScreenHeader } from '@/components/ScreenHeader';

export function SentVerificationCheck({
  failed,
  onRetry,
}: {
  /** The read failed. Otherwise it is still in flight, or held offline. */
  failed: boolean;
  onRetry: () => void;
}) {
  return (
    <SafeAreaView edges={['bottom']} className="flex-1 bg-surface-card">
      <ScreenHeader title="Diaspora verification" />
      {failed ? (
        <EmptyState
          layout="screen"
          alert
          icon="cloud-offline-outline"
          title="We could not check what you have already sent"
          message="Your documents may already be with a reviewer, so the form opens once we know. Check your connection and try again."
          actions={[{ label: 'Try again', onPress: onRetry }]}
        />
      ) : (
        <ListLoading label="Checking what you have already sent" />
      )}
    </SafeAreaView>
  );
}
