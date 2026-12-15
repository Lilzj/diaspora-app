/**
 * ContextCard — Collapsible conversation context banner
 *
 * Shows: entity image, title, price, status, and Conversation Insights.
 * The "Conversation Insights" panel is Diaspora's unique differentiator —
 * it shows the current live status of the original listing.
 */

import React, { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import type { ConversationContextSnapshot } from '@/types/conversation';
import { Icon, type IconName } from '@/components/Icon';
import { TradeSafetyNote } from '@/components/safety/TradeSafetyNote';
import { Card } from '@/components/Card';
import { Gutter } from '@/components/layout/gutter';
import { palettes, statusColours } from '@/design-system/tokens';
import { useTheme } from '@/design-system';

interface Props {
  context: ConversationContextSnapshot;
}

function getStatusColor(status?: string): string {
  switch (status) {
    case 'Available': case 'Active': return statusColours.success.solid;
    case 'Sold': case 'Rented': case 'Filled': return statusColours.error.solid;
    case 'Cancelled': case 'Unavailable': return palettes.neutral[500];
    case 'PriceChanged': return statusColours.warning.solid;
    default: return palettes.neutral[500];
  }
}

function getStatusLabel(status?: string): string {
  switch (status) {
    case 'Available': case 'Active': return 'Available';
    case 'Sold': return 'Sold';
    case 'Rented': return 'Rented';
    case 'Filled': return 'Position Filled';
    case 'Cancelled': return 'Cancelled';
    case 'Unavailable': return 'Unavailable';
    case 'PriceChanged': return 'Price Changed';
    default: return status || '';
  }
}

/**
 * The status's words, in the scheme's colours: the solid colours above are for its dot
 * and its mark, and as words they did not follow dark mode (RC-7).
 */
function getStatusTone(status?: string): 'success' | 'error' | 'warning' | null {
  switch (status) {
    case 'Available': case 'Active': return 'success';
    case 'Sold': case 'Rented': case 'Filled': return 'error';
    case 'PriceChanged': return 'warning';
    default: return null;
  }
}

/** The mark drawn before the status label, or none for a status this card does not know. */
function getStatusIcon(status?: string): IconName | null {
  switch (status) {
    case 'Available': case 'Active': return 'checkmark';
    case 'Sold': case 'Rented': case 'Filled': case 'Cancelled': case 'Unavailable': return 'close';
    case 'PriceChanged': return 'warning-outline';
    default: return null;
  }
}

function getContextIcon(type: string): IconName {
  const map: Record<string, IconName> = {
    MarketplaceListing: 'cart-outline', HousingListing: 'home-outline', JobOpportunity: 'briefcase-outline',
    ProviderInquiry: 'storefront-outline', CommunityEvent: 'calendar-outline', Organization: 'business-outline',
    CommunityGuide: 'book-outline', SupportTicket: 'shield-checkmark-outline', PrivateConversation: 'chatbubble-outline',
  };
  return map[type] || 'chatbubble-outline';
}

export function ContextCard({ context }: Props) {
  const [expanded, setExpanded] = useState(true);

  const hasInsight = context.currentEntityStatus || context.currentEntityStatusNote;
  const isNegativeStatus = ['Sold', 'Rented', 'Filled', 'Cancelled', 'Unavailable'].includes(
    context.currentEntityStatus || ''
  );
  const statusIcon = getStatusIcon(context.currentEntityStatus);
  const { tokens } = useTheme();
  const statusTone = getStatusTone(context.currentEntityStatus);
  const statusWords = statusTone ? tokens.color[statusTone].default : tokens.color.text.muted;

  return (
    <Gutter className="mb-3">
      <Card padding="none" className="overflow-hidden">
        {/* Header — always visible */}
        <TouchableOpacity
          onPress={() => setExpanded(!expanded)}
          activeOpacity={0.8}
          className="flex-row items-center p-3"
          accessibilityState={{ expanded }}
        >
          {context.entityImageUrl ? (
            <Image
              source={{ uri: context.entityImageUrl }}
              style={{ width: 48, height: 48, borderRadius: 10 }}
              contentFit="cover"
            />
          ) : (
            <View className="w-12 h-12 rounded-xl bg-surface-muted border border-subtle items-center justify-center">
              <Icon name={getContextIcon(context.type)} size="md" tone="primary" />
            </View>
          )}

          <View className="flex-1 ml-3">
            <View className="flex-row items-center">
              <Text className="text-[11px] text-content-muted font-bold uppercase tracking-wider mr-1">
                {context.type.replace(/([A-Z])/g, ' $1').trim()}
              </Text>
            </View>
            <Text className="text-sm font-bold text-content-primary" numberOfLines={1}>
              {context.entityTitle}
            </Text>
            {context.entitySubtitle && (
              <Text className="text-[11px] text-content-muted font-semibold" numberOfLines={1}>
                {context.entitySubtitle}
              </Text>
            )}
          </View>

          {context.entityPrice && (
            <View className="ml-2">
              {/* A price is ink, as every price on a card is (the owner's money decision,
                  14 Dec). It was the warning colour, which says something is wrong. */}
              <Text className="text-sm font-bold text-content-primary">{context.entityPrice}</Text>
            </View>
          )}

          <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size="xs" tone="faint" style={{ marginLeft: 8 }} />
        </TouchableOpacity>

        {/* Phase 11: dealing over a listing. Shown collapsed too, because the
            moment a member arranges a meet-up or a payment is in this thread. */}
        {(context.type === 'MarketplaceListing' || context.type === 'HousingListing') && (
          <View className="px-3 pb-3">
            <TradeSafetyNote compact />
          </View>
        )}

        {/* Expanded: Conversation Insights */}
        {expanded && (
          <View className="border-t border-faint">
            {/* Live Status */}
            {context.currentEntityStatus && (
              <View className="px-3 py-2.5 flex-row items-center justify-between">
                <Text className="text-[11px] text-content-muted font-semibold">Current Status</Text>
                <View className="flex-row items-center">
                  <View className="w-2 h-2 rounded-full mr-1.5"
                    style={{ backgroundColor: getStatusColor(context.currentEntityStatus) }} />
                  {statusIcon ? (
                    <Icon name={statusIcon} size="xs" color={getStatusColor(context.currentEntityStatus)} style={{ marginRight: 4 }} />
                  ) : null}
                  <Text className="text-[11px] font-bold"
                    style={{ color: statusWords }}>
                    {getStatusLabel(context.currentEntityStatus)}
                  </Text>
                </View>
              </View>
            )}

            {/* Status note / insight */}
            {context.currentEntityStatusNote && (
              <Card variant="inset" padding="none" className="mx-3 mb-3 px-3 py-2.5">
                <Text className={`text-[11px] font-semibold ${isNegativeStatus ? 'text-error-default' : 'text-warning-default'}`}>
                  {context.currentEntityStatusNote}
                </Text>
              </Card>
            )}

            {/* Deep link */}
            {context.deepLink && (
              <TouchableOpacity
                onPress={() => router.push(context.deepLink as never)}
                accessibilityRole="link"
                className="mx-3 mb-3 flex-row items-center"
              >
                {/* A link is neutral with ListRow's faint chevron, as the area's others are
                    (Wave 3h). It was success green with a text arrow (VI-005). */}
                <Text className="text-[11px] font-bold text-content-secondary">View original listing</Text>
                <Icon name="chevron-forward" size="xs" tone="faint" style={{ marginLeft: 4 }} />
              </TouchableOpacity>
            )}
          </View>
        )}
      </Card>
    </Gutter>
  );
}
