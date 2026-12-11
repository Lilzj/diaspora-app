/**
 * MessageActionSheet — Long-press context menu for messages
 */

import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import type { Message } from '@/types/conversation';
import { useThemeTokens } from '@/design-system';
import { Button } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { Sheet } from '@/components/overlays/AppModal';
import { Card } from '@/components/Card';

interface Props {
  visible: boolean;
  message: Message | null;
  isCurrentUser: boolean;
  onClose: () => void;
  onReply: () => void;
  onCopy: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onReport: () => void;
}

interface MessageAction {
  key: string;
  label: string;
  icon: IconName;
  alwaysShow?: boolean;
  senderOnly?: boolean;
  receiverOnly?: boolean;
  danger: boolean;
}

const actions: MessageAction[] = [
  { key: 'reply', label: 'Reply', icon: 'arrow-undo-outline', alwaysShow: true, danger: false },
  { key: 'copy', label: 'Copy Text', icon: 'copy-outline', alwaysShow: true, danger: false },
  { key: 'edit', label: 'Edit Message', icon: 'pencil-outline', senderOnly: true, danger: false },
  { key: 'delete', label: 'Delete Message', icon: 'trash-outline', senderOnly: true, danger: true },
  { key: 'report', label: 'Report Message', icon: 'flag-outline', receiverOnly: true, danger: true },
];

export function MessageActionSheet({
  visible, message, isCurrentUser,
  onClose, onReply, onCopy, onEdit, onDelete, onReport,
}: Props) {
  // Above the early return — a hook after it would run conditionally.
  const tokens = useThemeTokens();

  if (!message) return null;

  const handlers: Record<string, () => void> = {
    reply: onReply,
    copy: onCopy,
    edit: onEdit || (() => {}),
    delete: onDelete || (() => {}),
    report: onReport,
  };

  const visibleActions = actions.filter((a) => {
    if (message.isDeleted && a.key !== 'report') return false;
    if (a.senderOnly && !isCurrentUser) return false;
    if (a.receiverOnly && isCurrentUser) return false;
    return true;
  });

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      footer={<Button label="Cancel" variant="outline" onPress={onClose} />}
    >
      {/* Message preview */}
      {message.text && !message.isDeleted && (
        <Card variant="inset" padding="none" className="mb-4 px-4 py-3">
          <Text className="text-sm text-content-secondary" numberOfLines={2}>{message.text}</Text>
        </Card>
      )}

      {/* Actions */}
      {visibleActions.map((action, idx) => (
        <TouchableOpacity
          key={action.key}
          onPress={() => {
            onClose();
            setTimeout(() => handlers[action.key]?.(), 200);
          }}
          activeOpacity={0.7}
          className="flex-row items-center py-4"
          style={{
            borderTopWidth: idx === 0 ? 0 : 1,
            borderTopColor: tokens.color.neutral[100],
          }}
        >
          <Icon name={action.icon} size="sm" tone={action.danger ? 'error' : 'primary'} style={{ marginRight: 16 }} />
          <Text
            className="text-base font-semibold flex-1"
            style={{
              color: action.danger ? tokens.color.error.default : tokens.color.text.primary,
            }}
          >
            {action.label}
          </Text>
        </TouchableOpacity>
      ))}
    </Sheet>
  );
}
