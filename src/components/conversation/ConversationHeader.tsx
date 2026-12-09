/**
 * ConversationHeader — Top bar for the conversation screen
 */

import React from 'react';
import { View, Text, TouchableOpacity, Platform } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/components/Icon';
import { OnlineIndicator } from './OnlineIndicator';
import { usePresenceStore } from '@/store/presence';
import type { Conversation } from '@/types/conversation';
import {
  conversationInitials,
  conversationSubtitle,
  conversationTitle,
  otherParticipant,
} from '@/lib/platform/conversation-title';
import { backOr } from '@/lib/platform/navigation';
import { fixedColours } from '@/design-system/tokens';

interface Props {
  conversation: Conversation;
  onInfoPress?: () => void;
  onMorePress?: () => void;
}

export function ConversationHeader({ conversation, onInfoPress, onMorePress }: Props) {
  const insets = useSafeAreaInsets();
  const other = otherParticipant(conversation);
  const { getStatusLabel } = usePresenceStore();

  // **Not every conversation has another person in it.** Messaging an
  // organisation addresses the organisation, which is not a user and so is not
  // a participant — this said "Unknown" with a "?" avatar, directly above a
  // card displaying the organisation's name.
  const title = conversationTitle(conversation);
  const subtitle = conversationSubtitle(conversation);
  const initials = conversationInitials(conversation);

  return (
    <View
      className="bg-surface-card border-b border-faint flex-row items-center px-4"
      style={{
        paddingTop: Platform.OS === 'ios' ? insets.top + 8 : 12,
        paddingBottom: 12,
        shadowColor: fixedColours.black,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.06,
        shadowRadius: 6,
        elevation: 3,
      }}
    >
      {/* Back */}
      <TouchableOpacity
        onPress={() => backOr()}
        className="w-10 h-10 items-center justify-center rounded-full bg-surface-background border border-subtle mr-3"
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel="Go back"
      >
        <Icon name="arrow-back" size="sm" tone="secondary" />
      </TouchableOpacity>

      {/* Avatar + presence */}
      <TouchableOpacity onPress={onInfoPress} activeOpacity={0.8} className="relative mr-3">
        <View className="w-10 h-10 rounded-full bg-surface-muted border border-subtle items-center justify-center overflow-hidden">
          {other?.avatarUrl ? (
            <Image source={{ uri: other.avatarUrl }} style={{ width: 40, height: 40 }} contentFit="cover" />
          ) : (
            <Text className="text-sm font-bold text-warning-default">{initials}</Text>
          )}
        </View>
        {other && (
          <View className="absolute bottom-0 right-0">
            <OnlineIndicator userId={other.userId} size="sm" />
          </View>
        )}
      </TouchableOpacity>

      {/* Name + status */}
      <TouchableOpacity onPress={onInfoPress} activeOpacity={0.8} className="flex-1">
        <View className="flex-row items-center">
          <Text className="text-base font-bold text-content-primary mr-1.5" numberOfLines={1}>
            {title}
          </Text>
          {other?.trust.isVerified && (
            <View className="flex-row items-center gap-1 bg-surface-muted border border-subtle rounded px-1 py-0.5">
              <Icon name="checkmark-circle" size="xs" tone="success" />
              <Text className="text-[11px] font-bold text-success-default">VERIFIED</Text>
            </View>
          )}
        </View>
        {other ? (
          <View className="flex-row items-center mt-0.5">
            <OnlineIndicator userId={other.userId} size="sm" showLabel />
          </View>
        ) : subtitle ? (
          // An organisation has no presence to report. What it is says more
          // than an empty row would.
          <Text className="text-[11px] font-semibold text-content-muted mt-0.5" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </TouchableOpacity>

      {/* Actions */}
      <TouchableOpacity
        onPress={onMorePress}
        className="w-10 h-10 items-center justify-center"
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel="Conversation options"
      >
        <Icon name="ellipsis-vertical" size="sm" tone="tertiary" />
      </TouchableOpacity>
    </View>
  );
}
