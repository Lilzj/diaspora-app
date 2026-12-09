/**
 * MessageActionSheet — Long-press context menu for messages
 */

import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import type { Message } from '@/types/conversation';
import { useThemeTokens } from '@/design-system';
import { Button } from '@/components/Button';
import { Sheet } from '@/components/overlays/AppModal';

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

const actions = [
  { key: 'reply', label: 'Reply', icon: '↩', alwaysShow: true, danger: false },
  { key: 'copy', label: 'Copy Text', icon: '📋', alwaysShow: true, danger: false },
  { key: 'edit', label: 'Edit Message', icon: '✏️', senderOnly: true, danger: false },
  { key: 'delete', label: 'Delete Message', icon: '🗑️', senderOnly: true, danger: true },
  { key: 'report', label: 'Report Message', icon: '⚠️', receiverOnly: true, danger: true },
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
        <View className="mb-4 bg-surface-background border border-faint rounded-2xl px-4 py-3">
          <Text className="text-sm text-content-secondary" numberOfLines={2}>{message.text}</Text>
        </View>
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
          <Text className="text-xl mr-4">{action.icon}</Text>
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
