// ─────────────────────────────────────────────────────────────────────────────
// "Remove listing", for the owner, on the screen where they see their listing
//
// Added 13 Oct 2026 at the owner's request. Only jobs offered this on their own
// page; marketplace, housing and guides could be removed only from the Creator
// workspace, and businesses, events, organisations and updates not at all.
//
// Asks before acting, says what happened, and goes back — the item is gone, so
// the screen showing it has nothing left to show.
//
// It goes back only when the server has removed it. Three pages handed over a
// call that answers "refused" instead of throwing, so their owner read "Removed"
// of an item that everybody could still see (24 Dec 2026). `onRemove` answers
// nothing now, and the type check refuses a call whose answer would be missed.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';

import { useNotification } from '@/providers/notification-provider';
import { statusOf } from '@/lib/analytics/owner-holdings';
import { problemDetail } from '@/lib/api/marketplace-listings-api';
import { NO_ANSWER, gotNoAnswer } from '@/lib/domain/back-on-offer';
import { backOr } from '@/lib/platform/navigation';
import { FinancialError } from '@/lib/transport/financial-errors';
import { statusColours } from '@/design-system/tokens';

interface OwnerRemoveButtonProps {
  /** What the member calls it: "listing", "event", "update", "guide". */
  noun: string;
  /** The server call. Throws unless the server has removed it. */
  onRemove: () => Promise<void>;
  /** Where to go afterwards when there is no screen to go back to. */
  fallback?: string;
}

/** The server's reason for a no, or null when it gave none. Community Life's calls carry it as their message. */
const reasonOf = (cause: unknown): string | null =>
  cause instanceof FinancialError ? cause.message : problemDetail(cause);

export function OwnerRemoveButton({ noun, onRemove, fallback = '/(tabs)' }: OwnerRemoveButtonProps) {
  const { showAlert, showToast } = useNotification();
  const queryClient = useQueryClient();
  const [isRemoving, setIsRemoving] = useState(false);

  const remove = async () => {
    setIsRemoving(true);
    try {
      await onRemove();
      // Every list that held it refetches: Discover, My Listings, Creator Studio,
      // Home. Without this the item stayed on screen until a manual refresh
      // (14 Oct 2026). Removing is rare, so refreshing everything is cheap.
      void queryClient.invalidateQueries();
      showToast({ type: 'success', title: 'Removed', message: `Your ${noun} has been removed from Diaspora.` });
      backOr(fallback);
    } catch (cause) {
      // `NO_ANSWER` says to pull down, which not every one of these pages can do.
      const words = gotNoAnswer(statusOf(cause) ?? 0)
        ? { title: NO_ANSWER.title, message: 'It may not have gone through. Try again in a moment.' }
        : {
            title: `Could not remove this ${noun}`,
            message: reasonOf(cause) ?? 'Nothing was changed. Please try again in a moment.',
          };
      showAlert({ type: 'error', ...words });
    } finally {
      setIsRemoving(false);
    }
  };

  const confirm = () =>
    showAlert({
      type: 'warning',
      title: `Remove this ${noun}?`,
      message: `It will no longer be visible to anyone on Diaspora.`,
      buttons: [
        { text: 'Keep it', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => void remove() },
      ],
    });

  return (
    <TouchableOpacity
      onPress={confirm}
      disabled={isRemoving}
      accessibilityRole="button"
      accessibilityLabel={`Remove this ${noun}`}
      className="items-center py-4 mb-4"
    >
      {isRemoving ? (
        <ActivityIndicator color={statusColours.error.solid} />
      ) : (
        <Text className="text-sm font-bold text-error-default">Remove this {noun}</Text>
      )}
    </TouchableOpacity>
  );
}
