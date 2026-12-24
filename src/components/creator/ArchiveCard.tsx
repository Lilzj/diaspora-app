import React from 'react';
import { View, Text } from 'react-native';
import { Icon } from '@/components/Icon';
import { useNotification } from '@/providers/notification-provider';
import { ArchivedItem } from '@/types/creator';
import { useContentManagementStore } from '@/store/content-management';
import { pageRouteFor } from '@/lib/creator/editor-route';
import { canPerform, performWorkspaceAction } from '@/lib/creator/workspace-actions';
import { ContentTypeChip } from './ContentTypeChip';
import { Card } from '@/components/Card';
import { router } from 'expo-router';

interface ArchiveCardProps {
  item: ArchivedItem;
}

export const ArchiveCard: React.FC<ArchiveCardProps> = ({ item }) => {
  const { restoreItem, deletePermanently, loadContent } = useContentManagementStore();
  const { showAlert, showToast } = useNotification();

  // ── Both controls are real now ─────────────────────────────────────────
  //
  // The note here used to read: *"Restore has no route to call (`/restore`
  // exists per module, but for a Guid this card does not hold)"* — which named
  // the blocker exactly. The archive list is read from
  // `GET /{module}/…?status=Archived` rather than from `mockArchivedItems`, so
  // the card holds the Guid, and `POST /{module}/{id}/restore` and
  // `DELETE /{module}/{id}` are both callable.
  //
  // The local row still moves only **after** the server agrees. An optimistic
  // restore that had to be undone would be the same false report in a shorter
  // window.

  const handleRestore = async () => {
    const result = await performWorkspaceAction('restore', item.contentType, item.id);
    if (result.outcome === 'done') {
      restoreItem(item.id);
      loadContent();
      // A home or a listing comes back as a draft, and only its own page publishes it. Not each of them can be: one
      // that has sold stays sold.
      const page = ['Marketplace', 'Housing'].includes(item.contentType) ? pageRouteFor(item) : null;
      if (page) {
        showAlert({
          type: 'success',
          title: 'Restored',
          message: `"${item.title}" is a draft again, so only you can see it. Its page shows what you can do next.`,
          buttons: [
            { text: 'Later', style: 'cancel' },
            { text: 'Open it', onPress: () => router.push(page) },
          ],
        });
        return;
      }
      showToast({ type: 'success', title: 'Restored', message: `"${item.title}" is back in your workspace.` });
      return;
    }
    showToast({ type: 'error', title: 'Not restored', message: result.reason });
  };

  const handleDeletePermanent = () => {
    showAlert({
      type: 'warning',
      title: 'Delete permanently?',
      message: `"${item.title}" will be deleted. This cannot be undone.`,
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const result = await performWorkspaceAction('delete', item.contentType, item.id);
            if (result.outcome === 'done') {
              deletePermanently(item.id);
              loadContent();
              showToast({ type: 'success', title: 'Deleted', message: `"${item.title}" has been deleted.` });
              return;
            }
            showToast({ type: 'error', title: 'Not deleted', message: result.reason });
          },
        },
      ],
    });
  };

  return (
    <Card className="mb-3 opacity-90">
      <View className="flex-row justify-between items-start mb-2">
        <View className="flex-row items-center gap-2">
          <ContentTypeChip type={item.contentType} size="sm" />
          <View className="bg-surface-muted border border-subtle px-2 py-0.5 rounded-full">
            <Text className="text-[11px] font-bold text-content-tertiary uppercase">Reason: {item.archiveReason}</Text>
          </View>
        </View>

        <Text className="text-[11px] text-content-muted font-semibold">{item.archiveDate}</Text>
      </View>

      <Text className="text-sm font-bold text-content-strong leading-snug my-1">{item.title}</Text>

      <Text className="text-[11px] text-content-muted font-semibold mb-3">
        Original identity: {item.publishingIdentityName}
      </Text>

      <View className="flex-row justify-between items-center pt-2.5 border-t border-faint">
        {/* Withheld rather than offered-and-explained where the module has no
            route — an `Update` and a `Provider` are archivable in this client's
            type union and in nothing else. */}
        {canPerform('restore', item.contentType) ? (
          <Card
            variant="inset"
            padding="none"
            className="flex-row items-center gap-1 px-3.5 py-1.5"
            onPress={handleRestore}
            accessibilityRole="button"
            accessibilityLabel={`Restore ${item.title}`}
          >
            {/* Neutral: green on an action is a status colour used as decoration, and the link
                colour is brand amber's (primary-800, amber itself in dark), the one primary action's (Wave 3). */}
            <Icon name="arrow-undo-outline" size="xs" tone="secondary" />
            <Text className="text-xs font-bold text-content-secondary">Restore content</Text>
          </Card>
        ) : (
          <Text className="text-[11px] font-semibold text-content-muted">
            Restore this from the item itself
          </Text>
        )}

        {canPerform('delete', item.contentType) ? (
          <Card
            variant="inset"
            padding="none"
            className="flex-row items-center gap-1 px-3.5 py-1.5"
            onPress={handleDeletePermanent}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${item.title} permanently`}
          >
            {/* "Delete Permanently" came off when nothing was deleted. The route
                is wired, so the label says what it does again. */}
            <Icon name="trash-outline" size="xs" tone="error" />
            <Text className="text-xs font-bold text-error-default">Delete permanently</Text>
          </Card>
        ) : null}
      </View>
    </Card>
  );
};
