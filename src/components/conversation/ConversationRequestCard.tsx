/**
 * ConversationRequestCard — Pending conversation request UI
 */

import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Image } from 'expo-image';
import { Button } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import type { ConversationRequest } from '@/types/conversation';
import { Card } from '@/components/Card';
import { Gutter } from '@/components/layout/gutter';

interface Props {
  request: ConversationRequest;
  onAccept: () => void;
  onDecline: () => void;
  onBlock: () => void;
}

function getContextIcon(type: string): IconName {
  const map: Record<string, IconName> = {
    MarketplaceListing: 'cart-outline', HousingListing: 'home-outline', JobOpportunity: 'briefcase-outline',
    PrivateConversation: 'chatbubble-outline', ProviderInquiry: 'restaurant-outline',
  };
  return map[type] || 'chatbubble-outline';
}

export function ConversationRequestCard({ request, onAccept, onDecline, onBlock }: Props) {
  const initials = request.fromUser.displayName
    .split(' ').map((n) => n[0]).join('').slice(0, 2);

  return (
    <Gutter className="mb-3">
      <Card padding="none" className="overflow-hidden">
        {/* Request header */}
        <View className="bg-surface-muted border-b border-subtle px-4 py-2.5 flex-row items-center">
          <Icon name="mail-unread-outline" size="xs" tone="warning" style={{ marginRight: 8 }} />
          <Text className="text-xs font-bold text-warning-default">Message request</Text>
          {!request.fromUser.trust.isVerified && (
            <View className="ml-auto bg-surface-muted border border-subtle px-2 py-0.5 rounded-full">
              <Text className="text-[11px] font-bold text-content-tertiary">Unknown user</Text>
            </View>
          )}
        </View>

        {/* User info */}
        <View className="px-4 pt-4 pb-3 flex-row items-start">
          <View className="w-12 h-12 rounded-full bg-surface-muted border border-subtle items-center justify-center mr-3 overflow-hidden">
            {request.fromUser.avatarUrl ? (
              <Image source={{ uri: request.fromUser.avatarUrl }} style={{ width: 48, height: 48 }} contentFit="cover" />
            ) : (
              <Text className="text-base font-bold text-warning-default">{initials}</Text>
            )}
          </View>
          <View className="flex-1">
            <Text className="text-sm font-bold text-content-primary">{request.fromUser.displayName}</Text>
            <Text className="text-[11px] text-content-muted font-semibold">
              {request.fromUser.trust.memberSince ? `Member since ${request.fromUser.trust.memberSince}` : 'New member'}
            </Text>
          </View>
        </View>

        {/* Context */}
        <Card variant="inset" padding="none" className="mx-4 mb-3 px-3 py-2 flex-row items-center">
          <Icon name={getContextIcon(request.context.type)} size="xs" tone="primary" style={{ marginRight: 8 }} />
          <View className="flex-1">
            <Text className="text-[11px] font-bold text-content-muted uppercase">About</Text>
            <Text className="text-xs font-semibold text-content-secondary" numberOfLines={1}>{request.context.entityTitle}</Text>
          </View>
        </Card>

        {/* Preview message */}
        <Card variant="inset" padding="none" className="mx-4 mb-4 px-3 py-2.5">
          <Text className="text-sm text-content-secondary" numberOfLines={3}>{request.previewMessage}</Text>
        </Card>

        {/* Actions */}
        <View className="flex-row border-t border-faint">
          <TouchableOpacity
            onPress={onBlock}
            activeOpacity={0.7}
            className="flex-1 py-3.5 items-center border-r border-faint"
          >
            <Text className="text-xs font-bold text-content-muted">Block</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={onDecline}
            activeOpacity={0.7}
            className="flex-1 py-3.5 items-center border-r border-faint"
          >
            <Text className="text-xs font-bold text-content-tertiary">Decline</Text>
          </TouchableOpacity>
          {/* Outline: the requests list draws it on every card (VI-060). */}
          <Button
            label="Accept"
            icon="checkmark"
            variant="outline"
            size="sm"
            fullWidth={false}
            className="flex-[2] m-1"
            onPress={onAccept}
          />
        </View>
      </Card>
    </Gutter>
  );
}
