/**
 * ConversationCard — Inbox list item
 * Shows avatar, context, last message, unread badge, status indicators.
 */

import React, { useCallback } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { usePresenceStore } from '@/store/presence';
import { Icon, type IconName } from '@/components/Icon';
import { useTheme } from '@/design-system';
import { useScreenGutter } from '@/components/layout/gutter';
import { OnlineIndicator } from './OnlineIndicator';
import { ReadReceipt } from './ReadReceipt';
import type { Conversation } from '@/types/conversation';
import { conversationInitials, conversationTitle } from '@/lib/platform/conversation-title';
import { currentUserIdIn, isOwnMessage } from '@/lib/domain/conversation-identity';

interface Props {
  conversation: Conversation;
  onLongPress?: (conversation: Conversation) => void;
}

function getContextIcon(type: string): IconName {
  const map: Record<string, IconName> = {
    MarketplaceListing: 'cart-outline',
    HousingListing: 'home-outline',
    JobOpportunity: 'briefcase-outline',
    ProviderInquiry: 'restaurant-outline',
    CommunityEvent: 'calendar-outline',
    Organization: 'business-outline',
    CommunityGuide: 'book-outline',
    SupportTicket: 'shield-checkmark-outline',
    TrustAppeal: 'scale-outline',
    PrivateConversation: 'chatbubble-outline',
    AIAssistant: 'hardware-chip-outline',
    BusinessAccount: 'storefront-outline',
  };
  return map[type] || 'chatbubble-outline';
}

function formatTime(isoDate: string): string {
  const date = new Date(isoDate);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const mins = Math.floor(diff / 60000);
  const hrs = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  if (hrs < 24) return `${hrs}h`;
  if (days === 1) return 'Yesterday';
  if (days < 7) {
    return date.toLocaleDateString('en-GB', { weekday: 'short' });
  }
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function ConversationCard({ conversation, onLongPress }: Props) {
  const { getStatusLabel } = usePresenceStore();
  const { tokens } = useTheme();
  // The row spans the inbox; its content sits on the screen gutter.
  const gutter = useScreenGutter();
  const other = conversation.participants.find((p) => !p.isCurrentUser);

  const hasUnread = conversation.unreadCount > 0;
  const lastMsg = conversation.lastMessage;

  const getLastMessagePreview = useCallback((): { icon?: IconName; text: string } => {
    if (!lastMsg) return { text: 'Start a conversation' };
    if (lastMsg.isDeleted) return { icon: 'ban-outline', text: 'Message deleted' };
    if (lastMsg.type === 'image') return { icon: 'camera-outline', text: 'Photo' };
    if (lastMsg.type === 'voice') return { icon: 'mic-outline', text: 'Voice message' };
    if (lastMsg.type === 'document') return { icon: 'document-text-outline', text: 'Document' };
    if (lastMsg.type === 'system') return { text: lastMsg.text || '' };
    return { text: lastMsg.text || '' };
  }, [lastMsg]);
  const preview = getLastMessagePreview();

  // Falls back to the conversation's subject for the same reason the name does:
  // an organisation is not a participant, and '?' told the member nothing.
  const initials = conversationInitials(conversation);

  return (
    <TouchableOpacity
      onPress={() => router.push(`/conversation/${conversation.conversationId}`)}
      onLongPress={() => onLongPress?.(conversation)}
      activeOpacity={0.7}
      className="bg-surface-card py-3.5 flex-row items-center border-b border-faint"
      style={{ paddingHorizontal: gutter }}
    >
      {/* Avatar */}
      <View className="relative mr-3">
        <View className="w-13 h-13 rounded-full bg-surface-muted border border-subtle items-center justify-center overflow-hidden"
          style={{ width: 52, height: 52 }}>
          {other?.avatarUrl ? (
            <Image
              source={{ uri: other.avatarUrl }}
              // Blank, rather than the last conversation's face, while a recycled row loads this one.
              recyclingKey={other.avatarUrl}
              style={{ width: 52, height: 52 }}
              contentFit="cover"
            />
          ) : (
            <Text className="text-lg font-bold text-warning-default">{initials}</Text>
          )}
        </View>
        {/* Online indicator */}
        {other && (
          <View className="absolute bottom-0 right-0">
            <OnlineIndicator userId={other.userId} size="sm" />
          </View>
        )}
      </View>

      {/* Content */}
      <View className="flex-1 min-w-0">
        {/* Row 1: Name + time */}
        <View className="flex-row items-center justify-between mb-0.5">
          <View className="flex-row items-center flex-1 mr-2 min-w-0">
            {conversation.isPinned && (
              <Icon name="pin" size="xs" tone="primary" accessibilityLabel="Pinned" style={{ marginRight: 6 }} />
            )}
            {conversation.isMuted && (
              <Icon name="notifications-off" size="xs" tone="primary" accessibilityLabel="Muted" style={{ marginRight: 6 }} />
            )}
            <Text
              className={`font-bold text-content-primary flex-1 ${hasUnread ? 'font-bold' : ''}`}
              numberOfLines={1}
              style={{ fontSize: 14 }}
            >
              {conversationTitle(conversation)}
            </Text>
            {other?.trust.isVerified && (
              <View className="ml-1.5 bg-surface-muted border border-subtle px-1 py-0.5 rounded-xs">
                <Icon name="checkmark-circle" size="xs" tone="success" accessibilityLabel="Verified" />
              </View>
            )}
          </View>
          <Text className={`text-[11px] ml-2 ${hasUnread ? 'text-warning-default font-bold' : 'text-content-muted font-semibold'}`}>
            {lastMsg ? formatTime(lastMsg.createdAt) : ''}
          </Text>
        </View>

        {/* Row 2: Context chip */}
        <View className="flex-row items-center mb-1">
          <Icon name={getContextIcon(conversation.context.type)} size="xs" tone="muted" style={{ marginRight: 4 }} />
          <Text className="text-[11px] text-content-muted font-semibold" numberOfLines={1}>
            {conversation.context.entityTitle}
          </Text>
        </View>

        {/* Row 3: Message preview + unread */}
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center flex-1 min-w-0 mr-2">
            {/* The member's own last message carries its ticks. This compared
                with the fixtures' `'user-current'`, so on a real inbox it never did. */}
            {lastMsg && isOwnMessage(lastMsg, currentUserIdIn(conversation, null)) && (
              <View className="mr-1.5">
                <ReadReceipt status={lastMsg.delivery.status} size="xs" />
              </View>
            )}
            {preview.icon ? (
              <Icon name={preview.icon} size="xs" tone={hasUnread ? 'strong' : 'muted'} style={{ marginRight: 4 }} />
            ) : null}
            <Text
              className={`text-[13px] flex-1 ${hasUnread ? 'text-content-strong font-semibold' : 'text-content-muted font-normal'}`}
              numberOfLines={1}
            >
              {preview.text}
            </Text>
          </View>

          {/* The unread count in the badge colours the Messages tab counts unread in: it was
              amber, the one primary action's colour (OD-2, Wave 3h). Text, not `CountBadge`,
              which hides itself from screen readers: this row has no label that says the count. */}
          {hasUnread && (
            <View
              style={{ backgroundColor: tokens.color.navigation.badge }}
              className="rounded-full min-w-5 h-5 items-center justify-center px-1.5 ml-1"
            >
              <Text style={{ color: tokens.color.navigation.onBadge }} className="text-[11px] font-bold">
                {conversation.unreadCount > 99 ? '99+' : conversation.unreadCount}
              </Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}
