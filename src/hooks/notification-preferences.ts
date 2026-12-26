// What the member is told about, and by which way: `/notifications/preferences`,
// and which kinds of email they have unsubscribed from. The two share a file because
// a change to the first also changes the answer of the second.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { shouldRetryIntegration } from '@/hooks/integrations';
import {
  fetchNotificationPreferences,
  fetchNotificationSubscriptions,
  notificationKeys,
  updateNotificationPreferences,
  type NotificationSubscription,
} from '@/lib/api/notifications-api';
import { toIntegrationError } from '@/lib/integrations/errors';
import type {
  NotificationPreferences,
  UpdateNotificationPreferences,
} from '@/types/notification-preferences';

/**
 * B13's notification preferences.
 *
 * The **real** contract, unchanged. §14 forbids duplicating B13's preferences
 * and this hook is the whole of this phase's involvement with them: it reads and
 * writes `/notifications/preferences` through the client that already existed,
 * under B13's own query key, so the settings screen and the integration centre
 * share one cache entry rather than two that can disagree.
 */
export function useNotificationPreferences() {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: notificationKeys.preferences(),
    queryFn: () => fetchNotificationPreferences(),
    retry: shouldRetryIntegration,
    staleTime: 60_000,
  });

  const update = useMutation({
    mutationFn: (patch: UpdateNotificationPreferences) => updateNotificationPreferences(patch),
    onSuccess: (preferences: NotificationPreferences) => {
      queryClient.setQueryData(notificationKeys.preferences(), preferences);

      // A kind whose emails come again is no longer unsubscribed from. The answer says so already, and the
      // screen would offer "again" until the next read.
      const emailed = new Set(preferences.categories.filter((kind) => kind.email).map((kind) => kind.key));
      queryClient.setQueryData<NotificationSubscription[]>(notificationKeys.subscriptions(), (rows) =>
        rows?.map((row) =>
          emailed.has(row.categoryKey)
            ? { ...row, emailEnabled: true, unsubscribedAt: null, unsubscribeSource: null }
            : row
        )
      );
      void queryClient.invalidateQueries({ queryKey: notificationKeys.subscriptions() });
    },
  });

  return {
    preferences: query.data ?? null,
    isLoading: query.isLoading,
    error: query.error ? toIntegrationError(query.error) : null,
    update: update.mutate,
    isUpdating: update.isPending,
  };
}

/** Which kinds of email the member has unsubscribed from, and when. Read afresh each time: the link is outside the app. */
export function useNotificationSubscriptions() {
  return useQuery({
    queryKey: notificationKeys.subscriptions(),
    queryFn: () => fetchNotificationSubscriptions(),
    retry: shouldRetryIntegration,
  });
}
